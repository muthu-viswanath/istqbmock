import fs from 'node:fs';
import path from 'node:path';
import {
  collections,
  getNextSequenceBatch,
  type ChapterDoc,
  type ChapterResourceDoc,
  type MockTestDoc,
  type QuestionDoc,
} from './db.ts';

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

export async function seedIfEmpty(): Promise<void> {
  syncMaterialAssets();

  const cols = collections();
  const [chapterCount, questionCount, attemptCount] = await Promise.all([
    cols.chapters.countDocuments(),
    cols.questions.countDocuments(),
    cols.testAttempts.countDocuments(),
  ]);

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

  if (chapterCount > 0) {
    await Promise.all([
      cols.chapterResources.deleteMany({}),
      cols.questions.deleteMany({}),
      cols.mockTests.deleteMany({}),
      cols.chapters.deleteMany({}),
    ]);
  }

  const now = new Date().toISOString();

  const chapterStartId = await getNextSequenceBatch('chapters', data.chapters.length);
  const chapterIdMap = new Map<number, number>();
  const chapterDocs: ChapterDoc[] = data.chapters.map((ch, idx) => {
    const newId = chapterStartId + idx;
    chapterIdMap.set(ch.id, newId);
    return {
      id: newId,
      chapter_number: ch.chapter_number,
      title: ch.title,
      description: ch.description,
      syllabus_version: ch.syllabus_version,
      duration_minutes: ch.duration_minutes,
      pass_percentage: ch.pass_percentage,
      is_published: ch.is_published,
      created_at: now,
    };
  });
  if (chapterDocs.length > 0) {
    await cols.chapters.insertMany(chapterDocs);
  }

  const validTests = data.tests.filter((t) => chapterIdMap.has(t.chapter_id));
  const testStartId = await getNextSequenceBatch('mock_tests', validTests.length);
  const testIdMap = new Map<number, number>();
  const testDocs: MockTestDoc[] = validTests.map((t, idx) => {
    const newId = testStartId + idx;
    testIdMap.set(t.id, newId);
    return {
      id: newId,
      chapter_id: chapterIdMap.get(t.chapter_id)!,
      title: t.title,
      description: t.description,
      duration_minutes: t.duration_minutes,
      pass_percentage: t.pass_percentage,
      is_published: t.is_published,
      created_at: now,
    };
  });
  if (testDocs.length > 0) {
    await cols.mockTests.insertMany(testDocs);
  }

  const validQuestions = data.questions.filter((q) => chapterIdMap.has(q.chapter_id));
  const questionStartId = await getNextSequenceBatch('questions', validQuestions.length);
  const questionDocs: QuestionDoc[] = validQuestions.map((q, idx) => ({
    id: questionStartId + idx,
    chapter_id: chapterIdMap.get(q.chapter_id)!,
    test_id: q.test_id ? testIdMap.get(q.test_id) ?? null : null,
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
  if (questionDocs.length > 0) {
    await cols.questions.insertMany(questionDocs);
  }

  const validResources = data.resources.filter((r) => chapterIdMap.has(r.chapter_id));
  const resourceStartId = await getNextSequenceBatch('chapter_resources', validResources.length);
  const resourceDocs: ChapterResourceDoc[] = validResources.map((r, idx) => ({
    id: resourceStartId + idx,
    chapter_id: chapterIdMap.get(r.chapter_id)!,
    type: r.type,
    title: r.title,
    content: r.content,
    url: r.url,
    created_at: now,
  }));
  if (resourceDocs.length > 0) {
    await cols.chapterResources.insertMany(resourceDocs);
  }

  console.log(
    `Seeded MongoDB with ${chapterDocs.length} chapters, ${testDocs.length} tests, ${questionDocs.length} questions, ${resourceDocs.length} resources.`
  );
}
