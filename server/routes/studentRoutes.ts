import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth } from '../auth.ts';

export const studentRouter = Router();
studentRouter.use(requireAuth);

function finalizeAttempt(attemptId: number, status: 'completed' | 'timed_out') {
  const attempt = db
    .prepare(`
      SELECT
        ta.*,
        CASE WHEN ta.exam_mode = 'simulator' THEN 65 ELSE COALESCE(mt.pass_percentage, c.pass_percentage) END as pass_percentage
      FROM test_attempts ta
      JOIN chapters c ON c.id = ta.chapter_id
      LEFT JOIN mock_tests mt ON mt.id = ta.test_id
      WHERE ta.id = ?
    `)
    .get(attemptId) as
    | {
        id: number;
        status: string;
        total_questions: number;
        pass_percentage: number;
      }
    | undefined;

  if (!attempt || attempt.status !== 'in_progress') return;

  const answers = db
    .prepare(`
      SELECT aa.id, aa.selected_option, q.correct_option
      FROM attempt_answers aa
      JOIN questions q ON q.id = aa.question_id
      WHERE aa.attempt_id = ?
    `)
    .all(attemptId) as Array<{ id: number; selected_option: string | null; correct_option: string }>;

  let correctCount = 0;
  const updateAnswer = db.prepare('UPDATE attempt_answers SET is_correct = ? WHERE id = ?');

  db.exec('BEGIN;');
  try {
    for (const ans of answers) {
      const isCorrect = ans.selected_option && ans.selected_option === ans.correct_option ? 1 : 0;
      if (isCorrect) correctCount++;
      updateAnswer.run(isCorrect, ans.id);
    }

    const total = attempt.total_questions || answers.length || 1;
    const scorePct = Math.round((correctCount / total) * 1000) / 10;
    const passed = scorePct >= attempt.pass_percentage ? 1 : 0;

    db.prepare(`
      UPDATE test_attempts
      SET status = ?, completed_at = ?, correct_count = ?, score_percentage = ?, passed = ?
      WHERE id = ?
    `).run(status, new Date().toISOString(), correctCount, scorePct, passed, attemptId);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

studentRouter.get('/chapters', (req, res) => {
  const userId = req.user!.id;
  const chapters = db
    .prepare(`
      SELECT
        c.id,
        c.chapter_number,
        c.title,
        c.description,
        c.syllabus_version,
        c.duration_minutes,
        c.pass_percentage
      FROM chapters c
      WHERE c.is_published = 1
      ORDER BY c.chapter_number ASC, c.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const getTests = db.prepare(`
    SELECT
      mt.id,
      mt.chapter_id,
      mt.title,
      mt.description,
      mt.duration_minutes,
      mt.pass_percentage,
      COUNT(DISTINCT q.id) as question_count,
      (
        SELECT MAX(ta.score_percentage)
        FROM test_attempts ta
        WHERE ta.test_id = mt.id AND ta.user_id = ? AND ta.status != 'in_progress'
      ) as best_score,
      (
        SELECT COUNT(*)
        FROM test_attempts ta
        WHERE ta.test_id = mt.id AND ta.user_id = ? AND ta.status != 'in_progress'
      ) as attempts_count,
      (
        SELECT ta.id
        FROM test_attempts ta
        WHERE ta.test_id = mt.id AND ta.user_id = ? AND ta.status = 'in_progress'
        ORDER BY ta.id DESC
        LIMIT 1
      ) as active_attempt_id
    FROM mock_tests mt
    LEFT JOIN questions q ON q.test_id = mt.id
    WHERE mt.chapter_id = ? AND mt.is_published = 1
    GROUP BY mt.id
    HAVING question_count > 0
    ORDER BY mt.id ASC
  `);

  const getResources = db.prepare(`
    SELECT id, type, title, content, url
    FROM chapter_resources
    WHERE chapter_id = ?
    ORDER BY id ASC
  `);

  const enriched = chapters.map((ch) => ({
    ...ch,
    tests: getTests.all(userId, userId, userId, Number(ch.id)),
    resources: getResources.all(Number(ch.id)),
  }));

  res.json({ chapters: enriched });
});

function startTestById(userId: number, testId: number) {
  const test = db
    .prepare(`
      SELECT mt.*, c.is_published as chapter_published
      FROM mock_tests mt
      JOIN chapters c ON c.id = mt.chapter_id
      WHERE mt.id = ? AND mt.is_published = 1 AND c.is_published = 1
    `)
    .get(testId) as
    | { id: number; chapter_id: number; duration_minutes: number }
    | undefined;

  if (!test) {
    return { ok: false as const, error: 'Published mock test not found.', status: 404 };
  }

  const active = db
    .prepare(`
      SELECT id, expires_at
      FROM test_attempts
      WHERE user_id = ? AND test_id = ? AND status = 'in_progress'
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(userId, testId) as { id: number; expires_at: string } | undefined;

  if (active) {
    if (new Date(active.expires_at).getTime() > Date.now()) {
      return { ok: true as const, attemptId: active.id, resumed: true };
    }
    finalizeAttempt(active.id, 'timed_out');
  }

  const questions = db
    .prepare('SELECT id FROM questions WHERE test_id = ? ORDER BY RANDOM()')
    .all(testId) as Array<{ id: number }>;

  if (questions.length === 0) {
    return { ok: false as const, error: 'This mock test has no questions yet.', status: 400 };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + test.duration_minutes * 60 * 1000);

  db.exec('BEGIN;');
  let attemptId = 0;
  try {
    const attemptRes = db
      .prepare(`
        INSERT INTO test_attempts (user_id, chapter_id, test_id, status, started_at, expires_at, total_questions)
        VALUES (?, ?, ?, 'in_progress', ?, ?, ?)
      `)
      .run(userId, test.chapter_id, testId, now.toISOString(), expiresAt.toISOString(), questions.length);

    attemptId = Number(attemptRes.lastInsertRowid);

    const insertAns = db.prepare(`
      INSERT INTO attempt_answers (attempt_id, question_id, selected_option, is_flagged)
      VALUES (?, ?, NULL, 0)
    `);
    for (const q of questions) {
      insertAns.run(attemptId, q.id);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return { ok: true as const, attemptId, resumed: false };
}

studentRouter.post('/tests/:testId/start', (req, res) => {
  const result = startTestById(req.user!.id, Number(req.params.testId));
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  res.status(result.resumed ? 200 : 201).json({ attemptId: result.attemptId, resumed: result.resumed });
});

studentRouter.post('/chapters/:id/start', (req, res) => {
  const chapterId = Number(req.params.id);
  const firstTest = db
    .prepare(`
      SELECT mt.id
      FROM mock_tests mt
      JOIN questions q ON q.test_id = mt.id
      WHERE mt.chapter_id = ? AND mt.is_published = 1
      GROUP BY mt.id
      ORDER BY mt.id ASC
      LIMIT 1
    `)
    .get(chapterId) as { id: number } | undefined;

  if (!firstTest) {
    return res.status(404).json({ error: 'No published mock tests found for this chapter.' });
  }

  const result = startTestById(req.user!.id, firstTest.id);
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  res.status(result.resumed ? 200 : 201).json({ attemptId: result.attemptId, resumed: result.resumed });
});

const SIMULATOR_BLUEPRINT = [
  { chapterNumber: 1, count: 8 },
  { chapterNumber: 2, count: 6 },
  { chapterNumber: 3, count: 4 },
  { chapterNumber: 4, count: 11 },
  { chapterNumber: 5, count: 9 },
  { chapterNumber: 6, count: 2 },
];

studentRouter.get('/simulators', (req, res) => {
  const userId = req.user!.id;
  const simulators = [1, 2, 3].map((num) => {
    const stats = db
      .prepare(`
        SELECT
          MAX(CASE WHEN status != 'in_progress' THEN score_percentage END) as best_score,
          COUNT(CASE WHEN status != 'in_progress' THEN 1 END) as attempts_count,
          MAX(CASE WHEN status = 'in_progress' THEN id END) as active_attempt_id
        FROM test_attempts
        WHERE user_id = ? AND exam_mode = 'simulator' AND simulator_number = ?
      `)
      .get(userId, num) as {
        best_score: number | null;
        attempts_count: number;
        active_attempt_id: number | null;
      };

    return {
      simulator_number: num,
      title: `Final Exam Simulator ${num}`,
      description: `Full 40-question CTFL v4.0 mock exam (Set ${num}) following the official 6-chapter blueprint with 60-minute exam timer and no hints until submission.`,
      total_questions: 40,
      duration_minutes: 60,
      pass_percentage: 65,
      best_score: stats?.best_score ?? null,
      attempts_count: stats?.attempts_count ?? 0,
      active_attempt_id: stats?.active_attempt_id ?? null,
    };
  });

  const chapterAnalysis = db
    .prepare(`
      SELECT
        c.chapter_number,
        c.title as chapter_title,
        COUNT(aa.id) as total_questions,
        SUM(aa.is_correct) as correct_count
      FROM attempt_answers aa
      JOIN test_attempts ta ON ta.id = aa.attempt_id
      JOIN questions q ON q.id = aa.question_id
      JOIN chapters c ON c.id = q.chapter_id
      WHERE ta.user_id = ? AND ta.exam_mode = 'simulator' AND ta.status != 'in_progress'
      GROUP BY c.id
      ORDER BY c.chapter_number ASC
    `)
    .all(userId)
    .map((row: Record<string, unknown>) => {
      const total = Number(row.total_questions || 0);
      const correct = Number(row.correct_count || 0);
      return {
        chapter_number: Number(row.chapter_number),
        chapter_title: String(row.chapter_title),
        total_questions: total,
        correct_count: correct,
        percentage: total > 0 ? Math.round((correct / total) * 1000) / 10 : 0,
      };
    });

  res.json({ simulators, chapterAnalysis });
});

studentRouter.post('/simulators/:num/start', (req, res) => {
  const userId = req.user!.id;
  const simNum = Number(req.params.num);
  if (![1, 2, 3].includes(simNum)) {
    return res.status(400).json({ error: 'Simulator number must be 1, 2, or 3.' });
  }

  const active = db
    .prepare(`
      SELECT id, expires_at
      FROM test_attempts
      WHERE user_id = ? AND exam_mode = 'simulator' AND simulator_number = ? AND status = 'in_progress'
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(userId, simNum) as { id: number; expires_at: string } | undefined;

  if (active) {
    if (new Date(active.expires_at).getTime() > Date.now()) {
      return res.json({ attemptId: active.id, resumed: true });
    }
    finalizeAttempt(active.id, 'timed_out');
  }

  const pickedIds: number[] = [];
  for (const item of SIMULATOR_BLUEPRINT) {
    const offset = (simNum - 1) * item.count;
    const rows = db
      .prepare(`
        SELECT q.id
        FROM questions q
        JOIN chapters c ON c.id = q.chapter_id
        WHERE c.chapter_number = ?
        ORDER BY q.id ASC
        LIMIT ? OFFSET ?
      `)
      .all(item.chapterNumber, item.count, offset) as Array<{ id: number }>;

    for (const r of rows) pickedIds.push(r.id);
  }

  if (pickedIds.length < 40) {
    return res.status(400).json({
      error: `Not enough questions in the bank for Simulator ${simNum} (found ${pickedIds.length}/40).`,
    });
  }

  // Shuffle questions for realistic mixed-chapter exam order
  for (let i = pickedIds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pickedIds[i], pickedIds[j]] = [pickedIds[j], pickedIds[i]];
  }

  const firstChapter = db.prepare('SELECT id FROM chapters ORDER BY chapter_number ASC LIMIT 1').get() as {
    id: number;
  };
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);

  db.exec('BEGIN;');
  let attemptId = 0;
  try {
    const attemptRes = db
      .prepare(`
        INSERT INTO test_attempts (user_id, chapter_id, test_id, exam_mode, simulator_number, status, started_at, expires_at, total_questions)
        VALUES (?, ?, NULL, 'simulator', ?, 'in_progress', ?, ?, ?)
      `)
      .run(userId, firstChapter.id, simNum, now.toISOString(), expiresAt.toISOString(), pickedIds.length);

    attemptId = Number(attemptRes.lastInsertRowid);

    const insertAns = db.prepare(`
      INSERT INTO attempt_answers (attempt_id, question_id, selected_option, is_flagged)
      VALUES (?, ?, NULL, 0)
    `);
    for (const qId of pickedIds) {
      insertAns.run(attemptId, qId);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.status(201).json({ attemptId, resumed: false });
});

studentRouter.get('/attempts/:attemptId', (req, res) => {
  const userId = req.user!.id;
  const attemptId = Number(req.params.attemptId);

  const queryAttempt = () =>
    db
      .prepare(`
        SELECT
          ta.*,
          CASE WHEN ta.exam_mode = 'simulator' THEN 0 ELSE c.chapter_number END as chapter_number,
          CASE WHEN ta.exam_mode = 'simulator' THEN ('Final Exam Simulator ' || ta.simulator_number) ELSE c.title END as chapter_title,
          c.syllabus_version,
          CASE WHEN ta.exam_mode = 'simulator' THEN '40-Question CTFL v4.0 Exam' ELSE COALESCE(mt.title, 'Mock Test') END as test_title,
          CASE WHEN ta.exam_mode = 'simulator' THEN 60 ELSE COALESCE(mt.duration_minutes, c.duration_minutes) END as duration_minutes,
          CASE WHEN ta.exam_mode = 'simulator' THEN 65 ELSE COALESCE(mt.pass_percentage, c.pass_percentage) END as pass_percentage
        FROM test_attempts ta
        JOIN chapters c ON c.id = ta.chapter_id
        LEFT JOIN mock_tests mt ON mt.id = ta.test_id
        WHERE ta.id = ? AND ta.user_id = ?
      `)
      .get(attemptId, userId) as Record<string, unknown> | undefined;

  let attempt = queryAttempt();
  if (!attempt) {
    return res.status(404).json({ error: 'Test attempt not found.' });
  }

  if (attempt.status === 'in_progress' && new Date(String(attempt.expires_at)).getTime() <= Date.now()) {
    finalizeAttempt(attemptId, 'timed_out');
    attempt = queryAttempt()!;
  }

  const isCompleted = attempt.status !== 'in_progress';
  const remainingSeconds = isCompleted
    ? 0
    : Math.max(0, Math.floor((new Date(String(attempt.expires_at)).getTime() - Date.now()) / 1000));

  const items = db
    .prepare(`
      SELECT
        aa.question_id,
        aa.selected_option,
        aa.is_flagged,
        aa.is_correct,
        q.question_text,
        q.option_a,
        q.option_b,
        q.option_c,
        q.option_d,
        q.k_level,
        cq.chapter_number as question_chapter_number,
        cq.title as question_chapter_title
        ${isCompleted ? ', q.correct_option, q.explanation' : ''}
      FROM attempt_answers aa
      JOIN questions q ON q.id = aa.question_id
      JOIN chapters cq ON cq.id = q.chapter_id
      WHERE aa.attempt_id = ?
      ORDER BY aa.id ASC
    `)
    .all(attemptId);

  const chapterBreakdown = isCompleted
    ? (db
        .prepare(`
          SELECT
            cq.chapter_number,
            cq.title as chapter_title,
            COUNT(aa.id) as total_questions,
            SUM(aa.is_correct) as correct_count
          FROM attempt_answers aa
          JOIN questions q ON q.id = aa.question_id
          JOIN chapters cq ON cq.id = q.chapter_id
          WHERE aa.attempt_id = ?
          GROUP BY cq.id
          ORDER BY cq.chapter_number ASC
        `)
        .all(attemptId)
        .map((row: Record<string, unknown>) => {
          const total = Number(row.total_questions || 0);
          const correct = Number(row.correct_count || 0);
          return {
            chapter_number: Number(row.chapter_number),
            chapter_title: String(row.chapter_title),
            total_questions: total,
            correct_count: correct,
            percentage: total > 0 ? Math.round((correct / total) * 1000) / 10 : 0,
          };
        }))
    : [];

  res.json({
    attempt,
    remainingSeconds,
    items,
    chapterBreakdown,
  });
});

studentRouter.put('/attempts/:attemptId/answer', (req, res) => {
  const userId = req.user!.id;
  const attemptId = Number(req.params.attemptId);
  const questionId = Number(req.body?.questionId);

  const attempt = db
    .prepare('SELECT id, status, expires_at, exam_mode FROM test_attempts WHERE id = ? AND user_id = ?')
    .get(attemptId, userId) as { id: number; status: string; expires_at: string; exam_mode: string } | undefined;

  if (!attempt) {
    return res.status(404).json({ error: 'Attempt not found.' });
  }
  if (attempt.status !== 'in_progress') {
    return res.status(400).json({ error: 'This test attempt is already submitted.' });
  }
  if (new Date(attempt.expires_at).getTime() <= Date.now()) {
    finalizeAttempt(attemptId, 'timed_out');
    return res.status(409).json({ error: 'Time expired. Test has been auto-submitted.', timedOut: true });
  }

  const selected = req.body?.selectedOption;
  const flagged = req.body?.isFlagged;

  let feedback: {
    isCorrect: boolean;
    correctOption: 'A' | 'B' | 'C' | 'D';
    explanation: string;
  } | null = null;

  if (selected !== undefined) {
    const val = selected === null ? null : String(selected).toUpperCase();
    if (val !== null && !['A', 'B', 'C', 'D'].includes(val)) {
      return res.status(400).json({ error: 'Invalid option.' });
    }
    db.prepare('UPDATE attempt_answers SET selected_option = ? WHERE attempt_id = ? AND question_id = ?').run(
      val,
      attemptId,
      questionId
    );

    if (val !== null && attempt.exam_mode !== 'simulator') {
      const qRow = db
        .prepare('SELECT correct_option, explanation FROM questions WHERE id = ?')
        .get(questionId) as { correct_option: 'A' | 'B' | 'C' | 'D'; explanation: string } | undefined;
      if (qRow) {
        feedback = {
          isCorrect: val === qRow.correct_option,
          correctOption: qRow.correct_option,
          explanation: qRow.explanation || '',
        };
      }
    }
  }

  if (flagged !== undefined) {
    db.prepare('UPDATE attempt_answers SET is_flagged = ? WHERE attempt_id = ? AND question_id = ?').run(
      flagged ? 1 : 0,
      attemptId,
      questionId
    );
  }

  res.json({ ok: true, feedback });
});

studentRouter.post('/attempts/:attemptId/submit', (req, res) => {
  const userId = req.user!.id;
  const attemptId = Number(req.params.attemptId);

  const attempt = db
    .prepare('SELECT id, status, expires_at, exam_mode FROM test_attempts WHERE id = ? AND user_id = ?')
    .get(attemptId, userId) as { id: number; status: string; expires_at: string; exam_mode: string } | undefined;

  if (!attempt) {
    return res.status(404).json({ error: 'Attempt not found.' });
  }

  if (attempt.status === 'in_progress') {
    const isTimedOut = new Date(attempt.expires_at).getTime() <= Date.now();
    finalizeAttempt(attemptId, isTimedOut ? 'timed_out' : 'completed');
  }

  const updated = db.prepare('SELECT * FROM test_attempts WHERE id = ?').get(attemptId);
  res.json({ attempt: updated });
});

studentRouter.get('/history', (req, res) => {
  const userId = req.user!.id;
  const history = db
    .prepare(`
      SELECT
        ta.*,
        CASE WHEN ta.exam_mode = 'simulator' THEN 0 ELSE c.chapter_number END as chapter_number,
        CASE WHEN ta.exam_mode = 'simulator' THEN ('Final Exam Simulator ' || ta.simulator_number) ELSE c.title END as chapter_title,
        c.syllabus_version,
        CASE WHEN ta.exam_mode = 'simulator' THEN '40-Question CTFL v4.0 Exam' ELSE COALESCE(mt.title, 'Mock Test') END as test_title,
        CASE WHEN ta.exam_mode = 'simulator' THEN 60 ELSE COALESCE(mt.pass_percentage, c.pass_percentage) END as pass_percentage
      FROM test_attempts ta
      JOIN chapters c ON c.id = ta.chapter_id
      LEFT JOIN mock_tests mt ON mt.id = ta.test_id
      WHERE ta.user_id = ? AND ta.status != 'in_progress'
      ORDER BY ta.completed_at DESC
      LIMIT 30
    `)
    .all(userId);

  res.json({ history });
});

studentRouter.put('/profile', (req, res) => {
  const userId = req.user!.id;
  const phone = String(req.body?.phone || '').trim();
  if (!/^[+\d\s()-]{7,20}$/.test(phone)) {
    return res.status(400).json({ error: 'Please enter a valid mobile number (7–20 digits).' });
  }

  db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(phone, userId);
  const user = db
    .prepare('SELECT id, email, name, avatar_url, phone, role FROM users WHERE id = ?')
    .get(userId);
  res.json({ user });
});
