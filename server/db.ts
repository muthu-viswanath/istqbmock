import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'istqb_mock.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function hasColumn(table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === column);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_id TEXT UNIQUE,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'student')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      syllabus_version TEXT DEFAULT 'CTFL v4.0',
      duration_minutes INTEGER NOT NULL DEFAULT 15,
      pass_percentage INTEGER NOT NULL DEFAULT 65,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mock_tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      duration_minutes INTEGER NOT NULL DEFAULT 15,
      pass_percentage INTEGER NOT NULL DEFAULT 65,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chapter_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('syllabus', 'material', 'video')),
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chapter_id INTEGER NOT NULL,
      test_id INTEGER,
      question_text TEXT NOT NULL,
      option_a TEXT NOT NULL,
      option_b TEXT NOT NULL,
      option_c TEXT NOT NULL,
      option_d TEXT NOT NULL,
      correct_option TEXT NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
      explanation TEXT DEFAULT '',
      k_level TEXT DEFAULT 'K2',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE,
      FOREIGN KEY (test_id) REFERENCES mock_tests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS test_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      chapter_id INTEGER NOT NULL,
      test_id INTEGER,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'timed_out')),
      started_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      completed_at TEXT,
      total_questions INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      score_percentage REAL NOT NULL DEFAULT 0,
      passed INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE,
      FOREIGN KEY (test_id) REFERENCES mock_tests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attempt_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attempt_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      selected_option TEXT CHECK (selected_option IN ('A', 'B', 'C', 'D')),
      is_flagged INTEGER NOT NULL DEFAULT 0,
      is_correct INTEGER NOT NULL DEFAULT 0,
      UNIQUE(attempt_id, question_id),
      FOREIGN KEY (attempt_id) REFERENCES test_attempts(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    );
  `);

  // Safe migrations for existing databases
  if (!hasColumn('questions', 'test_id')) {
    db.exec('ALTER TABLE questions ADD COLUMN test_id INTEGER REFERENCES mock_tests(id) ON DELETE CASCADE;');
  }
  if (!hasColumn('test_attempts', 'test_id')) {
    db.exec('ALTER TABLE test_attempts ADD COLUMN test_id INTEGER REFERENCES mock_tests(id) ON DELETE CASCADE;');
  }
  if (!hasColumn('test_attempts', 'exam_mode')) {
    db.exec("ALTER TABLE test_attempts ADD COLUMN exam_mode TEXT NOT NULL DEFAULT 'chapter';");
  }
  if (!hasColumn('test_attempts', 'simulator_number')) {
    db.exec('ALTER TABLE test_attempts ADD COLUMN simulator_number INTEGER;');
  }
  if (!hasColumn('users', 'phone')) {
    db.exec("ALTER TABLE users ADD COLUMN phone TEXT DEFAULT '';");
  }
}

export function migrateChapterQuestionsToTests() {
  const chaptersWithOrphans = db
    .prepare(`
      SELECT DISTINCT c.id, c.title, c.duration_minutes, c.pass_percentage, c.is_published
      FROM chapters c
      JOIN questions q ON q.chapter_id = c.id
      WHERE q.test_id IS NULL
    `)
    .all() as Array<{
      id: number;
      title: string;
      duration_minutes: number;
      pass_percentage: number;
      is_published: number;
    }>;

  for (const ch of chaptersWithOrphans) {
    let existingTest = db
      .prepare('SELECT id FROM mock_tests WHERE chapter_id = ? ORDER BY id ASC LIMIT 1')
      .get(ch.id) as { id: number } | undefined;

    if (!existingTest) {
      const res = db
        .prepare(`
          INSERT INTO mock_tests (chapter_id, title, description, duration_minutes, pass_percentage, is_published)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          ch.id,
          'Mock Test 1',
          `Practice test for ${ch.title}`,
          ch.duration_minutes,
          ch.pass_percentage,
          ch.is_published
        );
      existingTest = { id: Number(res.lastInsertRowid) };
    }

    db.prepare('UPDATE questions SET test_id = ? WHERE chapter_id = ? AND test_id IS NULL').run(
      existingTest.id,
      ch.id
    );
    db.prepare('UPDATE test_attempts SET test_id = ? WHERE chapter_id = ? AND test_id IS NULL').run(
      existingTest.id,
      ch.id
    );
  }
}
