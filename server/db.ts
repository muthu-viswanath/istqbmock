import { MongoClient, type Collection, type Db } from 'mongodb';

export interface UserDoc {
  id: number;
  google_id: string;
  email: string;
  name: string;
  avatar_url: string;
  phone: string;
  role: 'admin' | 'student';
  created_at: string;
}

export interface ChapterDoc {
  id: number;
  chapter_number: number;
  title: string;
  description: string;
  syllabus_version: string;
  duration_minutes: number;
  pass_percentage: number;
  is_published: number;
  created_at: string;
}

export interface MockTestDoc {
  id: number;
  chapter_id: number;
  title: string;
  description: string;
  duration_minutes: number;
  pass_percentage: number;
  is_published: number;
  created_at: string;
}

export interface ChapterResourceDoc {
  id: number;
  chapter_id: number;
  type: 'syllabus' | 'material' | 'video';
  title: string;
  content: string;
  url: string;
  created_at: string;
}

export interface QuestionDoc {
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
  created_at: string;
}

export interface TestAttemptDoc {
  id: number;
  user_id: number;
  chapter_id: number;
  test_id: number | null;
  exam_mode: 'chapter' | 'simulator';
  simulator_number: number | null;
  status: 'in_progress' | 'completed' | 'timed_out';
  started_at: string;
  expires_at: string;
  completed_at: string | null;
  total_questions: number;
  correct_count: number;
  score_percentage: number;
  passed: number;
}

export interface AttemptAnswerDoc {
  id: number;
  attempt_id: number;
  question_id: number;
  selected_option: 'A' | 'B' | 'C' | 'D' | null;
  is_flagged: number;
  is_correct: number;
}

interface CounterDoc {
  _id: string;
  seq: number;
}

let client: MongoClient | null = null;
let database: Db | null = null;

export function getDb(): Db {
  if (!database) {
    throw new Error('MongoDB is not connected yet. Call initDatabase() first.');
  }
  return database;
}

export function collections() {
  const d = getDb();
  return {
    counters: d.collection<CounterDoc>('counters'),
    users: d.collection<UserDoc>('users'),
    chapters: d.collection<ChapterDoc>('chapters'),
    mockTests: d.collection<MockTestDoc>('mock_tests'),
    chapterResources: d.collection<ChapterResourceDoc>('chapter_resources'),
    questions: d.collection<QuestionDoc>('questions'),
    testAttempts: d.collection<TestAttemptDoc>('test_attempts'),
    attemptAnswers: d.collection<AttemptAnswerDoc>('attempt_answers'),
  };
}

export async function getNextSequence(name: string): Promise<number> {
  const res = await collections().counters.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return res!.seq;
}

export async function getNextSequenceBatch(name: string, count: number): Promise<number> {
  if (count <= 0) return 0;
  const res = await collections().counters.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: 'after' }
  );
  return res!.seq - count + 1;
}

export async function initDatabase(): Promise<void> {
  if (database) return;

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      'MONGODB_URI environment variable is not set. Add your MongoDB Atlas connection string to .env or Render Environment Variables.'
    );
  }

  const dbName = process.env.MONGODB_DB_NAME?.trim() || 'istqb_mock';
  client = new MongoClient(uri);
  await client.connect();
  database = client.db(dbName);

  const cols = collections();
  await Promise.all([
    cols.users.createIndex({ id: 1 }, { unique: true }),
    cols.users.createIndex({ email: 1 }, { unique: true }),
    cols.users.createIndex(
      { google_id: 1 },
      { unique: true, partialFilterExpression: { google_id: { $type: 'string', $gt: '' } } }
    ),
    cols.chapters.createIndex({ id: 1 }, { unique: true }),
    cols.chapters.createIndex({ chapter_number: 1, id: 1 }),
    cols.mockTests.createIndex({ id: 1 }, { unique: true }),
    cols.mockTests.createIndex({ chapter_id: 1, id: 1 }),
    cols.chapterResources.createIndex({ id: 1 }, { unique: true }),
    cols.chapterResources.createIndex({ chapter_id: 1, id: 1 }),
    cols.questions.createIndex({ id: 1 }, { unique: true }),
    cols.questions.createIndex({ chapter_id: 1, id: 1 }),
    cols.questions.createIndex({ test_id: 1, id: 1 }),
    cols.testAttempts.createIndex({ id: 1 }, { unique: true }),
    cols.testAttempts.createIndex({ user_id: 1, status: 1 }),
    cols.testAttempts.createIndex({ test_id: 1 }),
    cols.testAttempts.createIndex({ chapter_id: 1 }),
    cols.attemptAnswers.createIndex({ id: 1 }, { unique: true }),
    cols.attemptAnswers.createIndex({ attempt_id: 1, question_id: 1 }, { unique: true }),
  ]);

  console.log(`Connected to MongoDB Atlas database "${dbName}".`);
}

export async function migrateChapterQuestionsToTests(): Promise<void> {
  const cols = collections();
  const orphanQuestions = await cols.questions.find({ test_id: null }).toArray();
  if (orphanQuestions.length === 0) return;

  const chapterIds = [...new Set(orphanQuestions.map((q) => q.chapter_id))];
  const chapters = await cols.chapters.find({ id: { $in: chapterIds } }).toArray();

  for (const ch of chapters) {
    const existingTest = await cols.mockTests.findOne({ chapter_id: ch.id }, { sort: { id: 1 } });
    let testId = existingTest?.id;

    if (!testId) {
      testId = await getNextSequence('mock_tests');
      const newTest: MockTestDoc = {
        id: testId,
        chapter_id: ch.id,
        title: 'Mock Test 1',
        description: `Practice test for ${ch.title}`,
        duration_minutes: ch.duration_minutes,
        pass_percentage: ch.pass_percentage,
        is_published: ch.is_published,
        created_at: new Date().toISOString(),
      };
      await cols.mockTests.insertOne(newTest);
    }

    await cols.questions.updateMany(
      { chapter_id: ch.id, test_id: null },
      { $set: { test_id: testId } }
    );
    await cols.testAttempts.updateMany(
      { chapter_id: ch.id, test_id: null },
      { $set: { test_id: testId } }
    );
  }
}

export function stripMongoId<T extends Record<string, unknown>>(doc: T): Omit<T, '_id'> {
  const { _id: _unused, ...rest } = doc;
  return rest;
}
