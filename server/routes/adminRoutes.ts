import { Router, type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { collections, getNextSequence, getNextSequenceBatch, stripMongoId } from '../db.ts';
import { requireAdmin } from '../auth.ts';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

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
      correct_option: correct_option as 'A' | 'B' | 'C' | 'D',
      explanation,
      k_level,
    },
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const cols = collections();
    const [chapters, mockTests, totalQuestions, students, allAttempts] = await Promise.all([
      cols.chapters.find({}, { projection: { _id: 0 } }).sort({ chapter_number: 1, id: 1 }).toArray(),
      cols.mockTests.find({}, { projection: { _id: 0 } }).sort({ id: 1 }).toArray(),
      cols.questions.countDocuments(),
      cols.users.find({ role: 'student' }, { projection: { _id: 0 } }).sort({ created_at: -1, name: 1 }).toArray(),
      cols.testAttempts.find({}, { projection: { _id: 0 } }).toArray(),
    ]);

    const completedAttempts = allAttempts.filter((a) => a.status !== 'in_progress');
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const testMap = new Map(mockTests.map((t) => [t.id, t]));
    const studentMap = new Map(students.map((s) => [s.id, s]));

    // Ensure non-student users who took attempts are also resolvable if needed
    const missingUserIds = [...new Set(completedAttempts.map((a) => a.user_id).filter((id) => !studentMap.has(id)))];
    const extraUsers =
      missingUserIds.length > 0
        ? await cols.users.find({ id: { $in: missingUserIds } }, { projection: { _id: 0 } }).toArray()
        : [];
    const allUserMap = new Map([...students, ...extraUsers].map((u) => [u.id, u]));

    const stats = {
      total_chapters: chapters.length,
      total_tests: mockTests.length,
      total_questions: totalQuestions,
      total_students: students.length,
      total_attempts: completedAttempts.length,
    };

    const recentAttempts = [...completedAttempts]
      .sort((a, b) => String(b.completed_at || '').localeCompare(String(a.completed_at || '')))
      .slice(0, 15)
      .map((ta) => {
        const u = allUserMap.get(ta.user_id);
        const ch = chapterMap.get(ta.chapter_id);
        const mt = ta.test_id ? testMap.get(ta.test_id) : undefined;
        return {
          id: ta.id,
          status: ta.status,
          score_percentage: ta.score_percentage,
          passed: ta.passed,
          total_questions: ta.total_questions,
          correct_count: ta.correct_count,
          completed_at: ta.completed_at,
          student_name: u?.name || 'Unknown',
          student_email: u?.email || '',
          chapter_number: ta.exam_mode === 'simulator' ? 0 : (ch?.chapter_number ?? 0),
          chapter_title:
            ta.exam_mode === 'simulator'
              ? `Final Exam Simulator ${ta.simulator_number}`
              : (ch?.title || 'Chapter'),
          test_title:
            ta.exam_mode === 'simulator'
              ? '40-Question CTFL v4.0 Exam'
              : (mt?.title ?? null),
        };
      });

    const chapterTestPerformance = mockTests
      .map((mt) => {
        const ch = chapterMap.get(mt.chapter_id);
        if (!ch) return null;
        const attempts = completedAttempts.filter(
          (ta) => ta.test_id === mt.id && ta.exam_mode === 'chapter'
        );
        const attemptsCount = attempts.length;
        const avgScore =
          attemptsCount > 0
            ? round1(attempts.reduce((s, a) => s + a.score_percentage, 0) / attemptsCount)
            : null;
        const passRate =
          attemptsCount > 0
            ? round1((100 * attempts.filter((a) => a.passed === 1).length) / attemptsCount)
            : null;

        return {
          chapter_id: ch.id,
          chapter_number: ch.chapter_number,
          chapter_title: ch.title,
          test_id: mt.id,
          test_title: mt.title,
          attempts_count: attemptsCount,
          avg_score: avgScore,
          pass_rate: passRate,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.chapter_number - b.chapter_number || a.test_id - b.test_id);

    const simulatorPerformance = [1, 2, 3].map((num) => {
      const attempts = completedAttempts.filter(
        (ta) => ta.exam_mode === 'simulator' && ta.simulator_number === num
      );
      const attemptsCount = attempts.length;
      return {
        simulator_number: num,
        title: `Simulator ${num}`,
        attempts_count: attemptsCount,
        avg_score:
          attemptsCount > 0
            ? round1(attempts.reduce((s, a) => s + a.score_percentage, 0) / attemptsCount)
            : null,
        pass_rate:
          attemptsCount > 0
            ? round1((100 * attempts.filter((a) => a.passed === 1).length) / attemptsCount)
            : null,
      };
    });

    const totalStudents = students.length;
    const chapterParticipation = chapters.map((c) => {
      const attemptedUserIds = new Set(
        completedAttempts
          .filter(
            (ta) =>
              ta.chapter_id === c.id &&
              ta.exam_mode === 'chapter' &&
              studentMap.has(ta.user_id)
          )
          .map((ta) => ta.user_id)
      );
      const attempted = attemptedUserIds.size;
      return {
        chapter_id: c.id,
        chapter_number: c.chapter_number,
        chapter_title: c.title,
        attempted_students: attempted,
        total_students: totalStudents,
        participation_percentage:
          totalStudents > 0 ? round1((attempted / totalStudents) * 100) : 0,
      };
    });

    const registeredStudents = students.map((u) => {
      const userAttempts = completedAttempts.filter((ta) => ta.user_id === u.id);
      const attemptsCount = userAttempts.length;
      const avgScore =
        attemptsCount > 0
          ? round1(userAttempts.reduce((s, a) => s + a.score_percentage, 0) / attemptsCount)
          : null;
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        avatar_url: u.avatar_url || '',
        created_at: u.created_at,
        attempts_count: attemptsCount,
        avg_score: avgScore,
      };
    });

    res.json({
      stats,
      recentAttempts,
      chapterTestPerformance,
      simulatorPerformance,
      chapterParticipation,
      registeredStudents,
    });
  })
);

adminRouter.get(
  '/chapters/:id/student-scores',
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const cols = collections();
    const chapter = await cols.chapters.findOne(
      { id: chapterId },
      { projection: { _id: 0, id: 1, chapter_number: 1, title: 1 } }
    );

    if (!chapter) {
      return res.status(404).json({ error: 'Chapter not found.' });
    }

    const [tests, students, attempts] = await Promise.all([
      cols.mockTests
        .find({ chapter_id: chapterId }, { projection: { _id: 0, id: 1, title: 1 } })
        .sort({ id: 1 })
        .toArray(),
      cols.users
        .find({ role: 'student' }, { projection: { _id: 0, id: 1, name: 1, email: 1 } })
        .sort({ name: 1 })
        .toArray(),
      cols.testAttempts
        .find({
          chapter_id: chapterId,
          exam_mode: 'chapter',
          status: { $ne: 'in_progress' },
        })
        .toArray(),
    ]);

    const scoreMap = new Map<string, number>();
    for (const a of attempts) {
      if (!a.test_id) continue;
      const key = `${a.user_id}:${a.test_id}`;
      const prev = scoreMap.get(key);
      if (prev === undefined || a.score_percentage > prev) {
        scoreMap.set(key, a.score_percentage);
      }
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
        average_score: count > 0 ? round1(sum / count) : null,
      };
    });

    res.json({ chapter, tests, students: rows });
  })
);

adminRouter.get(
  '/chapters',
  asyncHandler(async (_req, res) => {
    const cols = collections();
    const [chapters, mockTests, questions, resources] = await Promise.all([
      cols.chapters.find({}, { projection: { _id: 0 } }).sort({ chapter_number: 1, id: 1 }).toArray(),
      cols.mockTests.find({}, { projection: { _id: 0, chapter_id: 1 } }).toArray(),
      cols.questions.find({}, { projection: { _id: 0, chapter_id: 1 } }).toArray(),
      cols.chapterResources.find({}, { projection: { _id: 0, chapter_id: 1, type: 1 } }).toArray(),
    ]);

    const enriched = chapters.map((c) => ({
      ...c,
      test_count: mockTests.filter((t) => t.chapter_id === c.id).length,
      question_count: questions.filter((q) => q.chapter_id === c.id).length,
      syllabus_count: resources.filter((r) => r.chapter_id === c.id && r.type === 'syllabus').length,
      material_count: resources.filter((r) => r.chapter_id === c.id && r.type === 'material').length,
      video_count: resources.filter((r) => r.chapter_id === c.id && r.type === 'video').length,
    }));

    res.json({ chapters: enriched });
  })
);

adminRouter.post(
  '/chapters',
  asyncHandler(async (req, res) => {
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

    const id = await getNextSequence('chapters');
    const chapter = {
      id,
      chapter_number,
      title,
      description,
      syllabus_version,
      duration_minutes,
      pass_percentage,
      is_published,
      created_at: new Date().toISOString(),
    };
    await collections().chapters.insertOne(chapter);
    res.status(201).json({ chapter: stripMongoId(chapter) });
  })
);

adminRouter.put(
  '/chapters/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await collections().chapters.findOne({ id });
    if (!existing) {
      return res.status(404).json({ error: 'Chapter not found.' });
    }

    const chapter_number =
      req.body?.chapter_number !== undefined ? Number(req.body.chapter_number) : existing.chapter_number;
    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const description =
      req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
    const syllabus_version =
      req.body?.syllabus_version !== undefined
        ? String(req.body.syllabus_version).trim()
        : existing.syllabus_version;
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

    await collections().chapters.updateOne(
      { id },
      {
        $set: {
          chapter_number,
          title,
          description,
          syllabus_version,
          duration_minutes,
          pass_percentage,
          is_published,
        },
      }
    );

    const chapter = await collections().chapters.findOne({ id }, { projection: { _id: 0 } });
    res.json({ chapter });
  })
);

adminRouter.delete(
  '/chapters/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const cols = collections();
    const attempts = await cols.testAttempts.find({ chapter_id: id }, { projection: { id: 1 } }).toArray();
    const attemptIds = attempts.map((a) => a.id);

    await Promise.all([
      attemptIds.length > 0 ? cols.attemptAnswers.deleteMany({ attempt_id: { $in: attemptIds } }) : Promise.resolve(),
      cols.testAttempts.deleteMany({ chapter_id: id }),
      cols.questions.deleteMany({ chapter_id: id }),
      cols.chapterResources.deleteMany({ chapter_id: id }),
      cols.mockTests.deleteMany({ chapter_id: id }),
      cols.chapters.deleteOne({ id }),
    ]);

    res.json({ ok: true });
  })
);

/* ---------------- Chapter Resources (Syllabus, Materials, Videos) ---------------- */

adminRouter.get(
  '/chapters/:id/resources',
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const resources = await collections()
      .chapterResources.find({ chapter_id: chapterId }, { projection: { _id: 0 } })
      .sort({ id: -1 })
      .toArray();
    res.json({ resources });
  })
);

adminRouter.post(
  '/chapters/:id/resources',
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const chapter = await collections().chapters.findOne({ id: chapterId }, { projection: { id: 1 } });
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

    const id = await getNextSequence('chapter_resources');
    const resource = {
      id,
      chapter_id: chapterId,
      type: type as 'syllabus' | 'material' | 'video',
      title,
      content,
      url,
      created_at: new Date().toISOString(),
    };
    await collections().chapterResources.insertOne(resource);
    res.status(201).json({ resource: stripMongoId(resource) });
  })
);

adminRouter.post(
  '/chapters/:id/materials/upload',
  materialUpload.single('file'),
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const chapter = await collections().chapters.findOne({ id: chapterId }, { projection: { id: 1 } });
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

    const id = await getNextSequence('chapter_resources');
    const resource = {
      id,
      chapter_id: chapterId,
      type: 'material' as const,
      title,
      content,
      url,
      created_at: new Date().toISOString(),
    };
    await collections().chapterResources.insertOne(resource);
    res.status(201).json({ resource: stripMongoId(resource) });
  })
);

adminRouter.put(
  '/resources/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await collections().chapterResources.findOne({ id });
    if (!existing) return res.status(404).json({ error: 'Resource not found.' });

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const content = req.body?.content !== undefined ? String(req.body.content).trim() : existing.content;
    const url = req.body?.url !== undefined ? String(req.body.url).trim() : existing.url;

    if (!title) return res.status(400).json({ error: 'Title cannot be empty.' });
    if (!isSafeResourceUrl(url)) {
      return res.status(400).json({ error: 'URL must start with http:// or https://.' });
    }

    await collections().chapterResources.updateOne({ id }, { $set: { title, content, url } });
    const resource = await collections().chapterResources.findOne({ id }, { projection: { _id: 0 } });
    res.json({ resource });
  })
);

adminRouter.delete(
  '/resources/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await collections().chapterResources.findOne({ id }, { projection: { url: 1 } });

    if (existing?.url && existing.url.startsWith('/uploads/materials/')) {
      const filename = path.basename(existing.url);
      const fullPath = path.join(materialsDir, filename);
      if (fs.existsSync(fullPath)) {
        fs.unlink(fullPath, () => {});
      }
    }

    await collections().chapterResources.deleteOne({ id });
    res.json({ ok: true });
  })
);

/* ---------------- Mock Tests under Chapters ---------------- */

adminRouter.get(
  '/chapters/:id/tests',
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const cols = collections();
    const [tests, questions] = await Promise.all([
      cols.mockTests.find({ chapter_id: chapterId }, { projection: { _id: 0 } }).sort({ id: 1 }).toArray(),
      cols.questions.find({ chapter_id: chapterId }, { projection: { _id: 0, test_id: 1 } }).toArray(),
    ]);

    const enriched = tests.map((t) => ({
      ...t,
      question_count: questions.filter((q) => q.test_id === t.id).length,
    }));
    res.json({ tests: enriched });
  })
);

adminRouter.post(
  '/chapters/:id/tests',
  asyncHandler(async (req, res) => {
    const chapterId = Number(req.params.id);
    const chapter = await collections().chapters.findOne({ id: chapterId }, { projection: { id: 1 } });
    if (!chapter) return res.status(404).json({ error: 'Chapter not found.' });

    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const duration_minutes = Math.max(1, Math.min(180, Number(req.body?.duration_minutes || 15)));
    const pass_percentage = Math.max(1, Math.min(100, Number(req.body?.pass_percentage || 65)));
    const is_published = req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1;

    if (!title) return res.status(400).json({ error: 'Test title is required.' });

    const id = await getNextSequence('mock_tests');
    const test = {
      id,
      chapter_id: chapterId,
      title,
      description,
      duration_minutes,
      pass_percentage,
      is_published,
      created_at: new Date().toISOString(),
    };
    await collections().mockTests.insertOne(test);
    res.status(201).json({ test: stripMongoId(test) });
  })
);

adminRouter.put(
  '/tests/:testId',
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.testId);
    const existing = await collections().mockTests.findOne({ id: testId });
    if (!existing) return res.status(404).json({ error: 'Test not found.' });

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const description =
      req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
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

    await collections().mockTests.updateOne(
      { id: testId },
      { $set: { title, description, duration_minutes, pass_percentage, is_published } }
    );
    const test = await collections().mockTests.findOne({ id: testId }, { projection: { _id: 0 } });
    res.json({ test });
  })
);

adminRouter.delete(
  '/tests/:testId',
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.testId);
    const cols = collections();
    const attempts = await cols.testAttempts.find({ test_id: testId }, { projection: { id: 1 } }).toArray();
    const attemptIds = attempts.map((a) => a.id);

    await Promise.all([
      attemptIds.length > 0 ? cols.attemptAnswers.deleteMany({ attempt_id: { $in: attemptIds } }) : Promise.resolve(),
      cols.testAttempts.deleteMany({ test_id: testId }),
      cols.questions.deleteMany({ test_id: testId }),
      cols.mockTests.deleteOne({ id: testId }),
    ]);

    res.json({ ok: true });
  })
);

/* ---------------- Questions under a Test ---------------- */

adminRouter.get(
  '/tests/:testId/questions',
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.testId);
    const questions = await collections()
      .questions.find({ test_id: testId }, { projection: { _id: 0 } })
      .sort({ id: -1 })
      .toArray();
    res.json({ questions });
  })
);

adminRouter.post(
  '/tests/:testId/questions',
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.testId);
    const test = await collections().mockTests.findOne(
      { id: testId },
      { projection: { id: 1, chapter_id: 1 } }
    );
    if (!test) return res.status(404).json({ error: 'Test not found.' });

    const parsed = validateQuestionInput(req.body || {});
    if ('error' in parsed) {
      return res.status(400).json({ error: parsed.error });
    }

    const q = parsed.data;
    const id = await getNextSequence('questions');
    const created = {
      id,
      chapter_id: test.chapter_id,
      test_id: testId,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_option: q.correct_option,
      explanation: q.explanation,
      k_level: q.k_level,
      created_at: new Date().toISOString(),
    };
    await collections().questions.insertOne(created);
    res.status(201).json({ question: stripMongoId(created) });
  })
);

adminRouter.put(
  '/questions/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await collections().questions.findOne({ id }, { projection: { id: 1 } });
    if (!existing) {
      return res.status(404).json({ error: 'Question not found.' });
    }

    const parsed = validateQuestionInput(req.body || {});
    if ('error' in parsed) {
      return res.status(400).json({ error: parsed.error });
    }

    const q = parsed.data;
    await collections().questions.updateOne({ id }, { $set: q });
    const updated = await collections().questions.findOne({ id }, { projection: { _id: 0 } });
    res.json({ question: updated });
  })
);

adminRouter.delete(
  '/questions/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await Promise.all([
      collections().attemptAnswers.deleteMany({ question_id: id }),
      collections().questions.deleteOne({ id }),
    ]);
    res.json({ ok: true });
  })
);

adminRouter.get('/template.csv', (_req, res) => {
  const csv = [
    'question_text,option_a,option_b,option_c,option_d,correct_option,k_level,explanation',
    '"Which of the following is a static testing technique?","Unit testing","Code review","System testing","Load testing","B","K1","Code reviews examine source code without executing it, making them static testing."',
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="istqb_questions_template.csv"');
  res.send(csv);
});

adminRouter.post(
  '/tests/:testId/upload',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const testId = Number(req.params.testId);
    const test = await collections().mockTests.findOne(
      { id: testId },
      { projection: { id: 1, chapter_id: 1 } }
    );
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
      correct_option: 'A' | 'B' | 'C' | 'D';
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

    const startId = await getNextSequenceBatch('questions', validQuestions.length);
    const now = new Date().toISOString();
    const docs = validQuestions.map((q, idx) => ({
      id: startId + idx,
      chapter_id: test.chapter_id,
      test_id: testId,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_option: q.correct_option,
      explanation: q.explanation,
      k_level: q.k_level,
      created_at: now,
    }));

    await collections().questions.insertMany(docs);

    res.status(201).json({
      importedCount: validQuestions.length,
      skippedCount: errors.length,
      errors: errors.slice(0, 10),
    });
  })
);
