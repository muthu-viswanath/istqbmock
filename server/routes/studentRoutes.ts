import { Router, type NextFunction, type Request, type Response } from 'express';
import { collections, getNextSequence, getNextSequenceBatch } from '../db.ts';
import { requireAuth } from '../auth.ts';

export const studentRouter = Router();
studentRouter.use(requireAuth);

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function finalizeAttempt(attemptId: number, status: 'completed' | 'timed_out') {
  const cols = collections();
  const attempt = await cols.testAttempts.findOne({ id: attemptId });
  if (!attempt || attempt.status !== 'in_progress') return;

  const [chapter, mockTest, answers] = await Promise.all([
    cols.chapters.findOne({ id: attempt.chapter_id }),
    attempt.test_id ? cols.mockTests.findOne({ id: attempt.test_id }) : Promise.resolve(null),
    cols.attemptAnswers.find({ attempt_id: attemptId }).toArray(),
  ]);

  const passPercentage =
    attempt.exam_mode === 'simulator'
      ? 65
      : (mockTest?.pass_percentage ?? chapter?.pass_percentage ?? 65);

  const qIds = answers.map((a) => a.question_id);
  const questions =
    qIds.length > 0
      ? await cols.questions
          .find({ id: { $in: qIds } }, { projection: { id: 1, correct_option: 1 } })
          .toArray()
      : [];
  const correctMap = new Map(questions.map((q) => [q.id, q.correct_option]));

  let correctCount = 0;
  const bulkOps = answers.map((ans) => {
    const correctOpt = correctMap.get(ans.question_id);
    const isCorrect = ans.selected_option && ans.selected_option === correctOpt ? 1 : 0;
    if (isCorrect) correctCount++;
    return {
      updateOne: {
        filter: { id: ans.id },
        update: { $set: { is_correct: isCorrect } },
      },
    };
  });

  if (bulkOps.length > 0) {
    await cols.attemptAnswers.bulkWrite(bulkOps);
  }

  const total = attempt.total_questions || answers.length || 1;
  const scorePct = round1((correctCount / total) * 100);
  const passed = scorePct >= passPercentage ? 1 : 0;

  await cols.testAttempts.updateOne(
    { id: attemptId },
    {
      $set: {
        status,
        completed_at: new Date().toISOString(),
        correct_count: correctCount,
        score_percentage: scorePct,
        passed,
      },
    }
  );
}

studentRouter.get(
  '/chapters',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const cols = collections();

    const [chapters, publishedTests, allQuestions, allResources, userAttempts] = await Promise.all([
      cols.chapters
        .find(
          { is_published: 1 },
          {
            projection: {
              _id: 0,
              id: 1,
              chapter_number: 1,
              title: 1,
              description: 1,
              syllabus_version: 1,
              duration_minutes: 1,
              pass_percentage: 1,
            },
          }
        )
        .sort({ chapter_number: 1, id: 1 })
        .toArray(),
      cols.mockTests
        .find(
          { is_published: 1 },
          {
            projection: {
              _id: 0,
              id: 1,
              chapter_id: 1,
              title: 1,
              description: 1,
              duration_minutes: 1,
              pass_percentage: 1,
            },
          }
        )
        .sort({ id: 1 })
        .toArray(),
      cols.questions.find({}, { projection: { _id: 0, test_id: 1 } }).toArray(),
      cols.chapterResources
        .find({}, { projection: { _id: 0, id: 1, chapter_id: 1, type: 1, title: 1, content: 1, url: 1 } })
        .sort({ id: 1 })
        .toArray(),
      cols.testAttempts.find({ user_id: userId }, { projection: { _id: 0 } }).toArray(),
    ]);

    const questionCountByTest = new Map<number, number>();
    for (const q of allQuestions) {
      if (q.test_id) {
        questionCountByTest.set(q.test_id, (questionCountByTest.get(q.test_id) || 0) + 1);
      }
    }

    const enriched = chapters.map((ch) => {
      const tests = publishedTests
        .filter((mt) => mt.chapter_id === ch.id && (questionCountByTest.get(mt.id) || 0) > 0)
        .map((mt) => {
          const mtAttempts = userAttempts.filter((ta) => ta.test_id === mt.id);
          const finished = mtAttempts.filter((ta) => ta.status !== 'in_progress');
          const active = mtAttempts
            .filter((ta) => ta.status === 'in_progress')
            .sort((a, b) => b.id - a.id)[0];

          return {
            ...mt,
            question_count: questionCountByTest.get(mt.id) || 0,
            best_score:
              finished.length > 0 ? Math.max(...finished.map((a) => a.score_percentage)) : null,
            attempts_count: finished.length,
            active_attempt_id: active ? active.id : null,
          };
        });

      const resources = allResources
        .filter((r) => r.chapter_id === ch.id)
        .map(({ chapter_id: _cid, ...rest }) => rest);

      return {
        ...ch,
        tests,
        resources,
      };
    });

    res.json({ chapters: enriched });
  })
);

async function startTestById(userId: number, testId: number) {
  const cols = collections();
  const test = await cols.mockTests.findOne({ id: testId, is_published: 1 });
  if (!test) {
    return { ok: false as const, error: 'Published mock test not found.', status: 404 };
  }

  const chapter = await cols.chapters.findOne({ id: test.chapter_id, is_published: 1 });
  if (!chapter) {
    return { ok: false as const, error: 'Published mock test not found.', status: 404 };
  }

  const active = await cols.testAttempts.findOne(
    { user_id: userId, test_id: testId, status: 'in_progress' },
    { sort: { id: -1 } }
  );

  if (active) {
    if (new Date(active.expires_at).getTime() > Date.now()) {
      return { ok: true as const, attemptId: active.id, resumed: true };
    }
    await finalizeAttempt(active.id, 'timed_out');
  }

  const questions = await cols.questions
    .find({ test_id: testId }, { projection: { id: 1 } })
    .toArray();

  if (questions.length === 0) {
    return { ok: false as const, error: 'This mock test has no questions yet.', status: 400 };
  }

  shuffleInPlace(questions);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + test.duration_minutes * 60 * 1000);
  const attemptId = await getNextSequence('test_attempts');

  await cols.testAttempts.insertOne({
    id: attemptId,
    user_id: userId,
    chapter_id: test.chapter_id,
    test_id: testId,
    exam_mode: 'chapter',
    simulator_number: null,
    status: 'in_progress',
    started_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    completed_at: null,
    total_questions: questions.length,
    correct_count: 0,
    score_percentage: 0,
    passed: 0,
  });

  const answerStartId = await getNextSequenceBatch('attempt_answers', questions.length);
  const answerDocs = questions.map((q, idx) => ({
    id: answerStartId + idx,
    attempt_id: attemptId,
    question_id: q.id,
    selected_option: null,
    is_flagged: 0,
    is_correct: 0,
  }));
  await cols.attemptAnswers.insertMany(answerDocs);

  return { ok: true as const, attemptId, resumed: false };
}

studentRouter.post(
  '/tests/:testId/start',
  asyncHandler(async (req, res) => {
    const result = await startTestById(req.user!.id, Number(req.params.testId));
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(result.resumed ? 200 : 201).json({ attemptId: result.attemptId, resumed: result.resumed });
  })
);

studentRouter.post(
  '/chapters/:id/start',
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const cols = collections();
    const tests = await cols.mockTests
      .find({ chapter_id: chapterId, is_published: 1 }, { projection: { id: 1 } })
      .sort({ id: 1 })
      .toArray();

    let firstTestId: number | null = null;
    for (const t of tests) {
      const count = await cols.questions.countDocuments({ test_id: t.id });
      if (count > 0) {
        firstTestId = t.id;
        break;
      }
    }

    if (!firstTestId) {
      return res.status(404).json({ error: 'No published mock tests found for this chapter.' });
    }

    const result = await startTestById(req.user!.id, firstTestId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(result.resumed ? 200 : 201).json({ attemptId: result.attemptId, resumed: result.resumed });
  })
);

const SIMULATOR_BLUEPRINT = [
  { chapterNumber: 1, count: 8 },
  { chapterNumber: 2, count: 6 },
  { chapterNumber: 3, count: 4 },
  { chapterNumber: 4, count: 11 },
  { chapterNumber: 5, count: 9 },
  { chapterNumber: 6, count: 2 },
];

studentRouter.get(
  '/simulators',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const cols = collections();

    const simAttempts = await cols.testAttempts
      .find({ user_id: userId, exam_mode: 'simulator' }, { projection: { _id: 0 } })
      .toArray();

    const simulators = [1, 2, 3].map((num) => {
      const forNum = simAttempts.filter((a) => a.simulator_number === num);
      const finished = forNum.filter((a) => a.status !== 'in_progress');
      const activeIds = forNum.filter((a) => a.status === 'in_progress').map((a) => a.id);

      return {
        simulator_number: num,
        title: `Final Exam Simulator ${num}`,
        description: `Full 40-question CTFL v4.0 mock exam (Set ${num}) following the official 6-chapter blueprint with 60-minute exam timer and no hints until submission.`,
        total_questions: 40,
        duration_minutes: 60,
        pass_percentage: 65,
        best_score:
          finished.length > 0 ? Math.max(...finished.map((a) => a.score_percentage)) : null,
        attempts_count: finished.length,
        active_attempt_id: activeIds.length > 0 ? Math.max(...activeIds) : null,
      };
    });

    const finishedSimIds = simAttempts
      .filter((a) => a.status !== 'in_progress')
      .map((a) => a.id);

    let chapterAnalysis: Array<{
      chapter_number: number;
      chapter_title: string;
      total_questions: number;
      correct_count: number;
      percentage: number;
    }> = [];

    if (finishedSimIds.length > 0) {
      const [answers, questions, chapters] = await Promise.all([
        cols.attemptAnswers.find({ attempt_id: { $in: finishedSimIds } }).toArray(),
        cols.questions.find({}, { projection: { id: 1, chapter_id: 1 } }).toArray(),
        cols.chapters.find({}, { projection: { id: 1, chapter_number: 1, title: 1 } }).toArray(),
      ]);
      const qChapterMap = new Map(questions.map((q) => [q.id, q.chapter_id]));
      const chMap = new Map(chapters.map((c) => [c.id, c]));

      const agg = new Map<number, { total: number; correct: number }>();
      for (const ans of answers) {
        const chId = qChapterMap.get(ans.question_id);
        if (!chId) continue;
        const cur = agg.get(chId) || { total: 0, correct: 0 };
        cur.total += 1;
        cur.correct += ans.is_correct ? 1 : 0;
        agg.set(chId, cur);
      }

      chapterAnalysis = [...agg.entries()]
        .map(([chId, counts]) => {
          const ch = chMap.get(chId);
          if (!ch) return null;
          return {
            chapter_number: ch.chapter_number,
            chapter_title: ch.title,
            total_questions: counts.total,
            correct_count: counts.correct,
            percentage: counts.total > 0 ? round1((counts.correct / counts.total) * 100) : 0,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.chapter_number - b.chapter_number);
    }

    res.json({ simulators, chapterAnalysis });
  })
);

studentRouter.post(
  '/simulators/:num/start',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const simNum = Number(req.params.num);
    if (![1, 2, 3].includes(simNum)) {
      return res.status(400).json({ error: 'Simulator number must be 1, 2, or 3.' });
    }

    const cols = collections();
    const active = await cols.testAttempts.findOne(
      { user_id: userId, exam_mode: 'simulator', simulator_number: simNum, status: 'in_progress' },
      { sort: { id: -1 } }
    );

    if (active) {
      if (new Date(active.expires_at).getTime() > Date.now()) {
        return res.json({ attemptId: active.id, resumed: true });
      }
      await finalizeAttempt(active.id, 'timed_out');
    }

    const chapters = await cols.chapters
      .find({}, { projection: { id: 1, chapter_number: 1 } })
      .sort({ chapter_number: 1, id: 1 })
      .toArray();
    const chapterIdsByNum = new Map<number, number[]>();
    for (const c of chapters) {
      const list = chapterIdsByNum.get(c.chapter_number) || [];
      list.push(c.id);
      chapterIdsByNum.set(c.chapter_number, list);
    }

    const pickedIds: number[] = [];
    for (const item of SIMULATOR_BLUEPRINT) {
      const chIds = chapterIdsByNum.get(item.chapterNumber) || [];
      if (chIds.length === 0) continue;
      const offset = (simNum - 1) * item.count;
      const rows = await cols.questions
        .find({ chapter_id: { $in: chIds } }, { projection: { id: 1 } })
        .sort({ id: 1 })
        .skip(offset)
        .limit(item.count)
        .toArray();

      for (const r of rows) pickedIds.push(r.id);
    }

    if (pickedIds.length < 40) {
      return res.status(400).json({
        error: `Not enough questions in the bank for Simulator ${simNum} (found ${pickedIds.length}/40).`,
      });
    }

    shuffleInPlace(pickedIds);

    const firstChapter = chapters[0];
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);
    const attemptId = await getNextSequence('test_attempts');

    await cols.testAttempts.insertOne({
      id: attemptId,
      user_id: userId,
      chapter_id: firstChapter.id,
      test_id: null,
      exam_mode: 'simulator',
      simulator_number: simNum,
      status: 'in_progress',
      started_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      completed_at: null,
      total_questions: pickedIds.length,
      correct_count: 0,
      score_percentage: 0,
      passed: 0,
    });

    const answerStartId = await getNextSequenceBatch('attempt_answers', pickedIds.length);
    const answerDocs = pickedIds.map((qId, idx) => ({
      id: answerStartId + idx,
      attempt_id: attemptId,
      question_id: qId,
      selected_option: null,
      is_flagged: 0,
      is_correct: 0,
    }));
    await cols.attemptAnswers.insertMany(answerDocs);

    res.status(201).json({ attemptId, resumed: false });
  })
);

studentRouter.get(
  '/attempts/:attemptId',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const attemptId = Number(req.params.attemptId);
    const cols = collections();

    const loadEnrichedAttempt = async () => {
      const ta = await cols.testAttempts.findOne(
        { id: attemptId, user_id: userId },
        { projection: { _id: 0 } }
      );
      if (!ta) return undefined;

      const [ch, mt] = await Promise.all([
        cols.chapters.findOne({ id: ta.chapter_id }),
        ta.test_id ? cols.mockTests.findOne({ id: ta.test_id }) : Promise.resolve(null),
      ]);

      return {
        ...ta,
        chapter_number: ta.exam_mode === 'simulator' ? 0 : (ch?.chapter_number ?? 0),
        chapter_title:
          ta.exam_mode === 'simulator'
            ? `Final Exam Simulator ${ta.simulator_number}`
            : (ch?.title ?? 'Chapter'),
        syllabus_version: ch?.syllabus_version ?? 'CTFL v4.0',
        test_title:
          ta.exam_mode === 'simulator'
            ? '40-Question CTFL v4.0 Exam'
            : (mt?.title ?? 'Mock Test'),
        duration_minutes:
          ta.exam_mode === 'simulator'
            ? 60
            : (mt?.duration_minutes ?? ch?.duration_minutes ?? 15),
        pass_percentage:
          ta.exam_mode === 'simulator'
            ? 65
            : (mt?.pass_percentage ?? ch?.pass_percentage ?? 65),
      };
    };

    let attempt = await loadEnrichedAttempt();
    if (!attempt) {
      return res.status(404).json({ error: 'Test attempt not found.' });
    }

    if (attempt.status === 'in_progress' && new Date(attempt.expires_at).getTime() <= Date.now()) {
      await finalizeAttempt(attemptId, 'timed_out');
      attempt = (await loadEnrichedAttempt())!;
    }

    const isCompleted = attempt.status !== 'in_progress';
    const remainingSeconds = isCompleted
      ? 0
      : Math.max(0, Math.floor((new Date(attempt.expires_at).getTime() - Date.now()) / 1000));

    const answers = await cols.attemptAnswers
      .find({ attempt_id: attemptId }, { projection: { _id: 0 } })
      .sort({ id: 1 })
      .toArray();

    const qIds = answers.map((a) => a.question_id);
    const [questions, chapters] = await Promise.all([
      qIds.length > 0
        ? cols.questions.find({ id: { $in: qIds } }, { projection: { _id: 0 } }).toArray()
        : Promise.resolve([]),
      cols.chapters.find({}, { projection: { _id: 0 } }).toArray(),
    ]);
    const qMap = new Map(questions.map((q) => [q.id, q]));
    const chMap = new Map(chapters.map((c) => [c.id, c]));

    const items = answers
      .map((aa) => {
        const q = qMap.get(aa.question_id);
        if (!q) return null;
        const cq = chMap.get(q.chapter_id);
        return {
          question_id: aa.question_id,
          selected_option: aa.selected_option,
          is_flagged: aa.is_flagged,
          is_correct: aa.is_correct,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          k_level: q.k_level,
          question_chapter_number: cq?.chapter_number ?? 0,
          question_chapter_title: cq?.title ?? '',
          ...(isCompleted ? { correct_option: q.correct_option, explanation: q.explanation } : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    let chapterBreakdown: Array<{
      chapter_number: number;
      chapter_title: string;
      total_questions: number;
      correct_count: number;
      percentage: number;
    }> = [];

    if (isCompleted) {
      const agg = new Map<number, { total: number; correct: number }>();
      for (const aa of answers) {
        const q = qMap.get(aa.question_id);
        if (!q) continue;
        const cur = agg.get(q.chapter_id) || { total: 0, correct: 0 };
        cur.total += 1;
        cur.correct += aa.is_correct ? 1 : 0;
        agg.set(q.chapter_id, cur);
      }
      chapterBreakdown = [...agg.entries()]
        .map(([chId, counts]) => {
          const cq = chMap.get(chId);
          if (!cq) return null;
          return {
            chapter_number: cq.chapter_number,
            chapter_title: cq.title,
            total_questions: counts.total,
            correct_count: counts.correct,
            percentage: counts.total > 0 ? round1((counts.correct / counts.total) * 100) : 0,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.chapter_number - b.chapter_number);
    }

    res.json({
      attempt,
      remainingSeconds,
      items,
      chapterBreakdown,
    });
  })
);

studentRouter.put(
  '/attempts/:attemptId/answer',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const attemptId = Number(req.params.attemptId);
    const questionId = Number(req.body?.questionId);
    const cols = collections();

    const attempt = await cols.testAttempts.findOne({ id: attemptId, user_id: userId });
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    if (attempt.status !== 'in_progress') {
      return res.status(400).json({ error: 'This test attempt is already submitted.' });
    }
    if (new Date(attempt.expires_at).getTime() <= Date.now()) {
      await finalizeAttempt(attemptId, 'timed_out');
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
      const val = selected === null ? null : (String(selected).toUpperCase() as 'A' | 'B' | 'C' | 'D');
      if (val !== null && !['A', 'B', 'C', 'D'].includes(val)) {
        return res.status(400).json({ error: 'Invalid option.' });
      }
      await cols.attemptAnswers.updateOne(
        { attempt_id: attemptId, question_id: questionId },
        { $set: { selected_option: val } }
      );

      if (val !== null && attempt.exam_mode !== 'simulator') {
        const qRow = await cols.questions.findOne(
          { id: questionId },
          { projection: { correct_option: 1, explanation: 1 } }
        );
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
      await cols.attemptAnswers.updateOne(
        { attempt_id: attemptId, question_id: questionId },
        { $set: { is_flagged: flagged ? 1 : 0 } }
      );
    }

    res.json({ ok: true, feedback });
  })
);

studentRouter.post(
  '/attempts/:attemptId/submit',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const attemptId = Number(req.params.attemptId);
    const cols = collections();

    const attempt = await cols.testAttempts.findOne({ id: attemptId, user_id: userId });
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }

    if (attempt.status === 'in_progress') {
      const isTimedOut = new Date(attempt.expires_at).getTime() <= Date.now();
      await finalizeAttempt(attemptId, isTimedOut ? 'timed_out' : 'completed');
    }

    const updated = await cols.testAttempts.findOne({ id: attemptId }, { projection: { _id: 0 } });
    res.json({ attempt: updated });
  })
);

studentRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const cols = collections();

    const [attempts, chapters, mockTests] = await Promise.all([
      cols.testAttempts
        .find({ user_id: userId, status: { $ne: 'in_progress' } }, { projection: { _id: 0 } })
        .sort({ completed_at: -1 })
        .limit(30)
        .toArray(),
      cols.chapters.find({}, { projection: { _id: 0 } }).toArray(),
      cols.mockTests.find({}, { projection: { _id: 0 } }).toArray(),
    ]);

    const chMap = new Map(chapters.map((c) => [c.id, c]));
    const mtMap = new Map(mockTests.map((t) => [t.id, t]));

    const history = attempts.map((ta) => {
      const ch = chMap.get(ta.chapter_id);
      const mt = ta.test_id ? mtMap.get(ta.test_id) : undefined;
      return {
        ...ta,
        chapter_number: ta.exam_mode === 'simulator' ? 0 : (ch?.chapter_number ?? 0),
        chapter_title:
          ta.exam_mode === 'simulator'
            ? `Final Exam Simulator ${ta.simulator_number}`
            : (ch?.title ?? 'Chapter'),
        syllabus_version: ch?.syllabus_version ?? 'CTFL v4.0',
        test_title:
          ta.exam_mode === 'simulator'
            ? '40-Question CTFL v4.0 Exam'
            : (mt?.title ?? 'Mock Test'),
        pass_percentage:
          ta.exam_mode === 'simulator'
            ? 60
            : (mt?.pass_percentage ?? ch?.pass_percentage ?? 65),
      };
    });

    res.json({ history });
  })
);

studentRouter.put(
  '/profile',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const phone = String(req.body?.phone || '').trim();
    if (!/^[+\d\s()-]{7,20}$/.test(phone)) {
      return res.status(400).json({ error: 'Please enter a valid mobile number (7–20 digits).' });
    }

    await collections().users.updateOne({ id: userId }, { $set: { phone } });
    const user = await collections().users.findOne(
      { id: userId },
      { projection: { _id: 0, id: 1, email: 1, name: 1, avatar_url: 1, phone: 1, role: 1 } }
    );
    res.json({ user });
  })
);
