import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { db } from '../db.ts';
import { requireAdmin } from '../auth.ts';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const materialsDir = path.resolve(process.cwd(), 'data', 'uploads', 'materials');
if (!fs.existsSync(materialsDir)) {
  fs.mkdirSync(materialsDir, { recursive: true });
}

const ALLOWED_MATERIAL_EXTS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.txt',
  '.md',
  '.csv',
  '.xlsx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

function isSafeResourceUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/uploads/materials/')) return true;
  return /^https?:\/\//i.test(url);
}

const materialUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, materialsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      const base = path
        .basename(file.originalname, path.extname(file.originalname))
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40);
      cb(null, `${base || 'material'}-${crypto.randomUUID().slice(0, 8)}${ext}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MATERIAL_EXTS.has(ext)) {
      return cb(new Error('Unsupported file type.'));
    }
    cb(null, true);
  },
  limits: { fileSize: 25 * 1024 * 1024 },
});

function validateQuestionInput(raw: Record<string, unknown>) {
  const question_text = String(raw.question_text ?? raw.question ?? '').trim();
  const option_a = String(raw.option_a ?? raw.a ?? '').trim();
  const option_b = String(raw.option_b ?? raw.b ?? '').trim();
  const option_c = String(raw.option_c ?? raw.c ?? '').trim();
  const option_d = String(raw.option_d ?? raw.d ?? '').trim();
  const correct_option = String(raw.correct_option ?? raw.correct ?? raw.answer ?? '')
    .trim()
    .toUpperCase();
  const explanation = String(raw.explanation ?? '').trim();
  const k_level = String(raw.k_level ?? raw.klevel ?? 'K2').trim().toUpperCase() || 'K2';

  if (!question_text || !option_a || !option_b || !option_c || !option_d) {
    return { error: 'Question text and all four options (A, B, C, D) are required.' };
  }
  if (!['A', 'B', 'C', 'D'].includes(correct_option)) {
    return { error: `Invalid correct_option "${correct_option}". Must be A, B, C, or D.` };
  }

  return {
    data: {
      question_text,
      option_a,
      option_b,
      option_c,
      option_d,
      correct_option,
      explanation,
      k_level,
    },
  };
}

adminRouter.get('/overview', (_req, res) => {
  const stats = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM chapters) as total_chapters,
        (SELECT COUNT(*) FROM mock_tests) as total_tests,
        (SELECT COUNT(*) FROM questions) as total_questions,
        (SELECT COUNT(*) FROM users WHERE role = 'student') as total_students,
        (SELECT COUNT(*) FROM test_attempts WHERE status != 'in_progress') as total_attempts
    `)
    .get();

  const recentAttempts = db
    .prepare(`
      SELECT
        ta.id,
        ta.status,
        ta.score_percentage,
        ta.passed,
        ta.total_questions,
        ta.correct_count,
        ta.completed_at,
        u.name as student_name,
        u.email as student_email,
        CASE WHEN ta.exam_mode = 'simulator' THEN 0 ELSE c.chapter_number END as chapter_number,
        CASE WHEN ta.exam_mode = 'simulator' THEN ('Final Exam Simulator ' || ta.simulator_number) ELSE c.title END as chapter_title,
        CASE WHEN ta.exam_mode = 'simulator' THEN '40-Question CTFL v4.0 Exam' ELSE mt.title END as test_title
      FROM test_attempts ta
      JOIN users u ON u.id = ta.user_id
      JOIN chapters c ON c.id = ta.chapter_id
      LEFT JOIN mock_tests mt ON mt.id = ta.test_id
      WHERE ta.status != 'in_progress'
      ORDER BY ta.completed_at DESC
      LIMIT 15
    `)
    .all();

  const chapterTestPerformance = db
    .prepare(`
      SELECT
        c.id as chapter_id,
        c.chapter_number,
        c.title as chapter_title,
        mt.id as test_id,
        mt.title as test_title,
        COUNT(CASE WHEN ta.status != 'in_progress' AND ta.exam_mode = 'chapter' THEN 1 END) as attempts_count,
        ROUND(AVG(CASE WHEN ta.status != 'in_progress' AND ta.exam_mode = 'chapter' THEN ta.score_percentage END), 1) as avg_score,
        ROUND(
          100.0 * SUM(CASE WHEN ta.status != 'in_progress' AND ta.exam_mode = 'chapter' AND ta.passed = 1 THEN 1 ELSE 0 END)
          / NULLIF(COUNT(CASE WHEN ta.status != 'in_progress' AND ta.exam_mode = 'chapter' THEN 1 END), 0),
          1
        ) as pass_rate
      FROM chapters c
      JOIN mock_tests mt ON mt.chapter_id = c.id
      LEFT JOIN test_attempts ta ON ta.test_id = mt.id
      GROUP BY mt.id
      ORDER BY c.chapter_number ASC, mt.id ASC
    `)
    .all();

  const simulatorPerformance = [1, 2, 3].map((num) => {
    const row = db
      .prepare(`
        SELECT
          COUNT(*) as attempts_count,
          ROUND(AVG(score_percentage), 1) as avg_score,
          ROUND(100.0 * SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) as pass_rate
        FROM test_attempts
        WHERE exam_mode = 'simulator' AND simulator_number = ? AND status != 'in_progress'
      `)
      .get(num) as { attempts_count: number; avg_score: number | null; pass_rate: number | null };

    return {
      simulator_number: num,
      title: `Simulator ${num}`,
      attempts_count: row?.attempts_count ?? 0,
      avg_score: row?.avg_score ?? null,
      pass_rate: row?.pass_rate ?? null,
    };
  });

  const totalStudentsRow = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student'")
    .get() as { count: number };
  const totalStudents = totalStudentsRow?.count || 0;

  const chapterParticipation = db
    .prepare(`
      SELECT
        c.id as chapter_id,
        c.chapter_number,
        c.title as chapter_title,
        COUNT(DISTINCT CASE WHEN u.role = 'student' AND ta.status != 'in_progress' AND ta.exam_mode = 'chapter' THEN ta.user_id END) as attempted_students
      FROM chapters c
      LEFT JOIN test_attempts ta ON ta.chapter_id = c.id
      LEFT JOIN users u ON u.id = ta.user_id
      GROUP BY c.id
      ORDER BY c.chapter_number ASC
    `)
    .all()
    .map((row: Record<string, unknown>) => {
      const attempted = Number(row.attempted_students || 0);
      return {
        chapter_id: Number(row.chapter_id),
        chapter_number: Number(row.chapter_number),
        chapter_title: String(row.chapter_title),
        attempted_students: attempted,
        total_students: totalStudents,
        participation_percentage:
          totalStudents > 0 ? Math.round((attempted / totalStudents) * 1000) / 10 : 0,
      };
    });

  const registeredStudents = db
    .prepare(`
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.avatar_url,
        u.created_at,
        COUNT(CASE WHEN ta.status != 'in_progress' THEN 1 END) as attempts_count,
        ROUND(AVG(CASE WHEN ta.status != 'in_progress' THEN ta.score_percentage END), 1) as avg_score
      FROM users u
      LEFT JOIN test_attempts ta ON ta.user_id = u.id
      WHERE u.role = 'student'
      GROUP BY u.id
      ORDER BY u.created_at DESC, u.name ASC
    `)
    .all();

  res.json({
    stats,
    recentAttempts,
    chapterTestPerformance,
    simulatorPerformance,
    chapterParticipation,
    registeredStudents,
  });
});

adminRouter.get('/chapters/:id/student-scores', (req, res) => {
  const chapterId = Number(req.params.id);
  const chapter = db
    .prepare('SELECT id, chapter_number, title FROM chapters WHERE id = ?')
    .get(chapterId) as { id: number; chapter_number: number; title: string } | undefined;

  if (!chapter) {
    return res.status(404).json({ error: 'Chapter not found.' });
  }

  const tests = db
    .prepare('SELECT id, title FROM mock_tests WHERE chapter_id = ? ORDER BY id ASC')
    .all(chapterId) as Array<{ id: number; title: string }>;

  const students = db
    .prepare("SELECT id, name, email FROM users WHERE role = 'student' ORDER BY name ASC")
    .all() as Array<{ id: number; name: string; email: string }>;

  const attemptRows = db
    .prepare(`
      SELECT
        user_id,
        test_id,
        MAX(score_percentage) as best_score
      FROM test_attempts
      WHERE chapter_id = ? AND exam_mode = 'chapter' AND status != 'in_progress'
      GROUP BY user_id, test_id
    `)
    .all(chapterId) as Array<{ user_id: number; test_id: number; best_score: number }>;

  const scoreMap = new Map<string, number>();
  for (const r of attemptRows) {
    scoreMap.set(`${r.user_id}:${r.test_id}`, r.best_score);
  }

  const rows = students.map((st) => {
    const scores: Record<number, number | null> = {};
    let sum = 0;
    let count = 0;
    for (const t of tests) {
      const val = scoreMap.get(`${st.id}:${t.id}`) ?? null;
      scores[t.id] = val;
      if (val !== null) {
        sum += val;
        count++;
      }
    }
    return {
      id: st.id,
      name: st.name,
      email: st.email,
      scores,
      attempted_tests: count,
      average_score: count > 0 ? Math.round((sum / count) * 10) / 10 : null,
    };
  });

  res.json({ chapter, tests, students: rows });
});

adminRouter.get('/chapters', (_req, res) => {
  const chapters = db
    .prepare(`
      SELECT
        c.*,
        (SELECT COUNT(*) FROM mock_tests mt WHERE mt.chapter_id = c.id) as test_count,
        (SELECT COUNT(*) FROM questions q WHERE q.chapter_id = c.id) as question_count,
        (SELECT COUNT(*) FROM chapter_resources cr WHERE cr.chapter_id = c.id AND cr.type = 'syllabus') as syllabus_count,
        (SELECT COUNT(*) FROM chapter_resources cr WHERE cr.chapter_id = c.id AND cr.type = 'material') as material_count,
        (SELECT COUNT(*) FROM chapter_resources cr WHERE cr.chapter_id = c.id AND cr.type = 'video') as video_count
      FROM chapters c
      ORDER BY c.chapter_number ASC, c.id ASC
    `)
    .all();

  res.json({ chapters });
});

adminRouter.post('/chapters', (req, res) => {
  const chapter_number = Number(req.body?.chapter_number);
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const syllabus_version = String(req.body?.syllabus_version || 'CTFL v4.0').trim();
  const duration_minutes = Math.max(1, Math.min(180, Number(req.body?.duration_minutes || 15)));
  const pass_percentage = Math.max(1, Math.min(100, Number(req.body?.pass_percentage || 65)));
  const is_published = req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1;

  if (!Number.isFinite(chapter_number) || chapter_number < 1 || !title) {
    return res.status(400).json({ error: 'Valid chapter_number and title are required.' });
  }

  const result = db
    .prepare(`
      INSERT INTO chapters (chapter_number, title, description, syllabus_version, duration_minutes, pass_percentage, is_published)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(chapter_number, title, description, syllabus_version, duration_minutes, pass_percentage, is_published);

  const chapter = db.prepare('SELECT * FROM chapters WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ chapter });
});

adminRouter.put('/chapters/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM chapters WHERE id = ?').get(id) as
    | {
        chapter_number: number;
        title: string;
        description: string;
        syllabus_version: string;
        duration_minutes: number;
        pass_percentage: number;
        is_published: number;
      }
    | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'Chapter not found.' });
  }

  const chapter_number = req.body?.chapter_number !== undefined ? Number(req.body.chapter_number) : existing.chapter_number;
  const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
  const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
  const syllabus_version =
    req.body?.syllabus_version !== undefined ? String(req.body.syllabus_version).trim() : existing.syllabus_version;
  const duration_minutes =
    req.body?.duration_minutes !== undefined
      ? Math.max(1, Math.min(180, Number(req.body.duration_minutes)))
      : existing.duration_minutes;
  const pass_percentage =
    req.body?.pass_percentage !== undefined
      ? Math.max(1, Math.min(100, Number(req.body.pass_percentage)))
      : existing.pass_percentage;
  const is_published =
    req.body?.is_published !== undefined
      ? req.body.is_published === false || req.body.is_published === 0
        ? 0
        : 1
      : existing.is_published;

  if (!title) {
    return res.status(400).json({ error: 'Title cannot be empty.' });
  }

  db.prepare(`
    UPDATE chapters
    SET chapter_number = ?, title = ?, description = ?, syllabus_version = ?, duration_minutes = ?, pass_percentage = ?, is_published = ?
    WHERE id = ?
  `).run(chapter_number, title, description, syllabus_version, duration_minutes, pass_percentage, is_published, id);

  const chapter = db.prepare('SELECT * FROM chapters WHERE id = ?').get(id);
  res.json({ chapter });
});

adminRouter.delete('/chapters/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM chapters WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ---------------- Chapter Resources (Syllabus, Materials, Videos) ---------------- */

adminRouter.get('/chapters/:id/resources', (req, res) => {
  const chapterId = Number(req.params.id);
  const resources = db
    .prepare('SELECT * FROM chapter_resources WHERE chapter_id = ? ORDER BY id DESC')
    .all(chapterId);
  res.json({ resources });
});

adminRouter.post('/chapters/:id/resources', (req, res) => {
  const chapterId = Number(req.params.id);
  const chapter = db.prepare('SELECT id FROM chapters WHERE id = ?').get(chapterId);
  if (!chapter) return res.status(404).json({ error: 'Chapter not found.' });

  const type = String(req.body?.type || '').trim();
  const title = String(req.body?.title || '').trim();
  const content = String(req.body?.content || '').trim();
  const url = String(req.body?.url || '').trim();

  if (!['syllabus', 'material', 'video'].includes(type)) {
    return res.status(400).json({ error: 'Resource type must be syllabus, material, or video.' });
  }
  if (!title) {
    return res.status(400).json({ error: 'Title is required.' });
  }
  if (!isSafeResourceUrl(url)) {
    return res.status(400).json({ error: 'URL must start with http:// or https://.' });
  }

  const result = db
    .prepare(`
      INSERT INTO chapter_resources (chapter_id, type, title, content, url)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(chapterId, type, title, content, url);

  const resource = db.prepare('SELECT * FROM chapter_resources WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ resource });
});

adminRouter.post('/chapters/:id/materials/upload', materialUpload.single('file'), (req, res) => {
  const chapterId = Number(req.params.id);
  const chapter = db.prepare('SELECT id FROM chapters WHERE id = ?').get(chapterId);
  if (!chapter) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(404).json({ error: 'Chapter not found.' });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'Please select a file to upload.' });
  }

  const title = String(req.body?.title || req.file.originalname).trim();
  const content = String(req.body?.content || '').trim();
  const url = `/uploads/materials/${req.file.filename}`;

  const result = db
    .prepare(`
      INSERT INTO chapter_resources (chapter_id, type, title, content, url)
      VALUES (?, 'material', ?, ?, ?)
    `)
    .run(chapterId, title, content, url);

  const resource = db.prepare('SELECT * FROM chapter_resources WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ resource });
});

adminRouter.put('/resources/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM chapter_resources WHERE id = ?').get(id) as
    | { title: string; content: string; url: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
  const content = req.body?.content !== undefined ? String(req.body.content).trim() : existing.content;
  const url = req.body?.url !== undefined ? String(req.body.url).trim() : existing.url;

  if (!title) return res.status(400).json({ error: 'Title cannot be empty.' });
  if (!isSafeResourceUrl(url)) {
    return res.status(400).json({ error: 'URL must start with http:// or https://.' });
  }

  db.prepare('UPDATE chapter_resources SET title = ?, content = ?, url = ? WHERE id = ?').run(
    title,
    content,
    url,
    id
  );
  const resource = db.prepare('SELECT * FROM chapter_resources WHERE id = ?').get(id);
  res.json({ resource });
});

adminRouter.delete('/resources/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT url FROM chapter_resources WHERE id = ?').get(id) as
    | { url: string }
    | undefined;

  if (existing?.url && existing.url.startsWith('/uploads/materials/')) {
    const filename = path.basename(existing.url);
    const fullPath = path.join(materialsDir, filename);
    if (fs.existsSync(fullPath)) {
      fs.unlink(fullPath, () => {});
    }
  }

  db.prepare('DELETE FROM chapter_resources WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ---------------- Mock Tests under Chapters ---------------- */

adminRouter.get('/chapters/:id/tests', (req, res) => {
  const chapterId = Number(req.params.id);
  const tests = db
    .prepare(`
      SELECT
        mt.*,
        COUNT(DISTINCT q.id) as question_count
      FROM mock_tests mt
      LEFT JOIN questions q ON q.test_id = mt.id
      WHERE mt.chapter_id = ?
      GROUP BY mt.id
      ORDER BY mt.id ASC
    `)
    .all(chapterId);
  res.json({ tests });
});

adminRouter.post('/chapters/:id/tests', (req, res) => {
  const chapterId = Number(req.params.id);
  const chapter = db.prepare('SELECT id FROM chapters WHERE id = ?').get(chapterId);
  if (!chapter) return res.status(404).json({ error: 'Chapter not found.' });

  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const duration_minutes = Math.max(1, Math.min(180, Number(req.body?.duration_minutes || 15)));
  const pass_percentage = Math.max(1, Math.min(100, Number(req.body?.pass_percentage || 65)));
  const is_published = req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1;

  if (!title) return res.status(400).json({ error: 'Test title is required.' });

  const result = db
    .prepare(`
      INSERT INTO mock_tests (chapter_id, title, description, duration_minutes, pass_percentage, is_published)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(chapterId, title, description, duration_minutes, pass_percentage, is_published);

  const test = db.prepare('SELECT * FROM mock_tests WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ test });
});

adminRouter.put('/tests/:testId', (req, res) => {
  const testId = Number(req.params.testId);
  const existing = db.prepare('SELECT * FROM mock_tests WHERE id = ?').get(testId) as
    | {
        title: string;
        description: string;
        duration_minutes: number;
        pass_percentage: number;
        is_published: number;
      }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Test not found.' });

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
  const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
  const duration_minutes =
    req.body?.duration_minutes !== undefined
      ? Math.max(1, Math.min(180, Number(req.body.duration_minutes)))
      : existing.duration_minutes;
  const pass_percentage =
    req.body?.pass_percentage !== undefined
      ? Math.max(1, Math.min(100, Number(req.body.pass_percentage)))
      : existing.pass_percentage;
  const is_published =
    req.body?.is_published !== undefined
      ? req.body.is_published === false || req.body.is_published === 0
        ? 0
        : 1
      : existing.is_published;

  if (!title) return res.status(400).json({ error: 'Test title cannot be empty.' });

  db.prepare(`
    UPDATE mock_tests
    SET title = ?, description = ?, duration_minutes = ?, pass_percentage = ?, is_published = ?
    WHERE id = ?
  `).run(title, description, duration_minutes, pass_percentage, is_published, testId);

  const test = db.prepare('SELECT * FROM mock_tests WHERE id = ?').get(testId);
  res.json({ test });
});

adminRouter.delete('/tests/:testId', (req, res) => {
  const testId = Number(req.params.testId);
  db.prepare('DELETE FROM mock_tests WHERE id = ?').run(testId);
  res.json({ ok: true });
});

/* ---------------- Questions under a Test ---------------- */

adminRouter.get('/tests/:testId/questions', (req, res) => {
  const testId = Number(req.params.testId);
  const questions = db.prepare('SELECT * FROM questions WHERE test_id = ? ORDER BY id DESC').all(testId);
  res.json({ questions });
});

adminRouter.post('/tests/:testId/questions', (req, res) => {
  const testId = Number(req.params.testId);
  const test = db.prepare('SELECT id, chapter_id FROM mock_tests WHERE id = ?').get(testId) as
    | { id: number; chapter_id: number }
    | undefined;
  if (!test) return res.status(404).json({ error: 'Test not found.' });

  const parsed = validateQuestionInput(req.body || {});
  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const q = parsed.data;
  const result = db
    .prepare(`
      INSERT INTO questions (chapter_id, test_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, k_level)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      test.chapter_id,
      testId,
      q.question_text,
      q.option_a,
      q.option_b,
      q.option_c,
      q.option_d,
      q.correct_option,
      q.explanation,
      q.k_level
    );

  const created = db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ question: created });
});

adminRouter.put('/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM questions WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Question not found.' });
  }

  const parsed = validateQuestionInput(req.body || {});
  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const q = parsed.data;
  db.prepare(`
    UPDATE questions
    SET question_text = ?, option_a = ?, option_b = ?, option_c = ?, option_d = ?, correct_option = ?, explanation = ?, k_level = ?
    WHERE id = ?
  `).run(q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.explanation, q.k_level, id);

  const updated = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  res.json({ question: updated });
});

adminRouter.delete('/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM questions WHERE id = ?').run(id);
  res.json({ ok: true });
});

adminRouter.get('/template.csv', (_req, res) => {
  const csv = [
    'question_text,option_a,option_b,option_c,option_d,correct_option,k_level,explanation',
    '"Which of the following is a static testing technique?","Unit testing","Code review","System testing","Load testing","B","K1","Code reviews examine source code without executing it, making them static testing."',
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="istqb_questions_template.csv"');
  res.send(csv);
});

adminRouter.post('/tests/:testId/upload', upload.single('file'), (req, res) => {
  const testId = Number(req.params.testId);
  const test = db.prepare('SELECT id, chapter_id FROM mock_tests WHERE id = ?').get(testId) as
    | { id: number; chapter_id: number }
    | undefined;
  if (!test) {
    return res.status(404).json({ error: 'Test not found.' });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'Please attach a CSV or JSON file.' });
  }

  const content = req.file.buffer.toString('utf8').replace(/^\uFEFF/, '');
  const filename = req.file.originalname.toLowerCase();

  let records: Record<string, unknown>[] = [];
  try {
    if (filename.endsWith('.json')) {
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed)) {
        return res.status(400).json({ error: 'JSON file must contain an array of question objects.' });
      }
      records = parsed;
    } else {
      records = parse(content, {
        columns: (headers: string[]) => headers.map((h) => h.trim().toLowerCase()),
        skip_empty_lines: true,
        trim: true,
      });
    }
  } catch (err) {
    return res.status(400).json({
      error: `Failed to parse file: ${err instanceof Error ? err.message : 'Invalid format'}`,
    });
  }

  if (records.length === 0) {
    return res.status(400).json({ error: 'The uploaded file contains no question rows.' });
  }

  const validQuestions: Array<{
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_option: string;
    explanation: string;
    k_level: string;
  }> = [];
  const errors: string[] = [];

  records.forEach((row, idx) => {
    const result = validateQuestionInput(row);
    if ('error' in result) {
      errors.push(`Row ${idx + 1}: ${result.error}`);
    } else {
      validQuestions.push(result.data);
    }
  });

  if (validQuestions.length === 0) {
    return res.status(400).json({ error: 'No valid questions found.', details: errors.slice(0, 10) });
  }

  const insertStmt = db.prepare(`
    INSERT INTO questions (chapter_id, test_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, k_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN;');
  try {
    for (const q of validQuestions) {
      insertStmt.run(
        test.chapter_id,
        testId,
        q.question_text,
        q.option_a,
        q.option_b,
        q.option_c,
        q.option_d,
        q.correct_option,
        q.explanation,
        q.k_level
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.status(201).json({
    importedCount: validQuestions.length,
    skippedCount: errors.length,
    errors: errors.slice(0, 10),
  });
});
