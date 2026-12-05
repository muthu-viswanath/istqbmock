import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.ts';

interface SeedData {
  chapters: Array<{
    id: number;
    chapter_number: number;
    title: string;
    description: string;
    syllabus_version: string;
    duration_minutes: number;
    pass_percentage: number;
    is_published: number;
  }>;
  tests: Array<{
    id: number;
    chapter_id: number;
    title: string;
    description: string;
    duration_minutes: number;
    pass_percentage: number;
    is_published: number;
  }>;
  questions: Array<{
    id: number;
    chapter_id: number;
    test_id: number | null;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_option: 'A' | 'B' | 'C' | 'D';
    explanation: string;
    k_level: string;
  }>;
  resources: Array<{
    id: number;
    chapter_id: number;
    type: 'syllabus' | 'material' | 'video';
    title: string;
    content: string;
    url: string;
  }>;
}

function syncMaterialAssets() {
  const srcDir = path.resolve(process.cwd(), 'server', 'assets', 'materials');
  const destDir = path.resolve(process.cwd(), 'data', 'uploads', 'materials');
  if (!fs.existsSync(srcDir)) return;
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  for (const file of fs.readdirSync(srcDir)) {
    const srcFile = path.join(srcDir, file);
    const destFile = path.join(destDir, file);
    if (!fs.existsSync(destFile)) {
      fs.copyFileSync(srcFile, destFile);
    }
  }
}

export function seedIfEmpty() {
  syncMaterialAssets();

  const chapterCount = (db.prepare('SELECT COUNT(*) as count FROM chapters').get() as { count: number }).count;
  const questionCount = (db.prepare('SELECT COUNT(*) as count FROM questions').get() as { count: number }).count;
  const attemptCount = (db.prepare('SELECT COUNT(*) as count FROM test_attempts').get() as { count: number }).count;

  // Skip if already seeded with the full bank (or if users already have attempts)
  if (chapterCount > 0 && (questionCount > 25 || attemptCount > 0)) {
    return;
  }

  const seedPath = path.resolve(process.cwd(), 'server', 'seed-data.json');
  if (!fs.existsSync(seedPath)) {
    console.warn('Seed file server/seed-data.json not found; skipping seed.');
    return;
  }

  const data = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as SeedData;

  const insertChapter = db.prepare(`
    INSERT INTO chapters (chapter_number, title, description, syllabus_version, duration_minutes, pass_percentage, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertTest = db.prepare(`
    INSERT INTO mock_tests (chapter_id, title, description, duration_minutes, pass_percentage, is_published)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertQuestion = db.prepare(`
    INSERT INTO questions (chapter_id, test_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, k_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertResource = db.prepare(`
    INSERT INTO chapter_resources (chapter_id, type, title, content, url)
    VALUES (?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN;');
  try {
    // If upgrading from the initial 21-question starter seed with 0 attempts, replace cleanly
    if (chapterCount > 0) {
      db.exec('DELETE FROM chapter_resources; DELETE FROM questions; DELETE FROM mock_tests; DELETE FROM chapters;');
    }

    const chapterIdMap = new Map<number, number>();
    for (const ch of data.chapters) {
      const res = insertChapter.run(
        ch.chapter_number,
        ch.title,
        ch.description,
        ch.syllabus_version,
        ch.duration_minutes,
        ch.pass_percentage,
        ch.is_published
      );
      chapterIdMap.set(ch.id, Number(res.lastInsertRowid));
    }

    const testIdMap = new Map<number, number>();
    for (const t of data.tests) {
      const newChapterId = chapterIdMap.get(t.chapter_id);
      if (!newChapterId) continue;
      const res = insertTest.run(
        newChapterId,
        t.title,
        t.description,
        t.duration_minutes,
        t.pass_percentage,
        t.is_published
      );
      testIdMap.set(t.id, Number(res.lastInsertRowid));
    }

    for (const q of data.questions) {
      const newChapterId = chapterIdMap.get(q.chapter_id);
      const newTestId = q.test_id ? testIdMap.get(q.test_id) ?? null : null;
      if (!newChapterId) continue;
      insertQuestion.run(
        newChapterId,
        newTestId,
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

    for (const r of data.resources) {
      const newChapterId = chapterIdMap.get(r.chapter_id);
      if (!newChapterId) continue;
      insertResource.run(newChapterId, r.type, r.title, r.content, r.url);
    }

    db.exec('COMMIT;');
    console.log(
      `Seeded ${data.chapters.length} chapters, ${data.tests.length} mock tests, ${data.questions.length} questions, and ${data.resources.length} resources.`
    );
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
