export interface User {
  id: number;
  email: string;
  name: string;
  avatar_url: string;
  phone?: string;
  role: 'admin' | 'student';
}

export interface AuthConfig {
  googleEnabled: boolean;
}

export interface ChapterResource {
  id: number;
  chapter_id?: number;
  type: 'syllabus' | 'material' | 'video';
  title: string;
  content: string;
  url: string;
}

export interface MockTest {
  id: number;
  chapter_id: number;
  title: string;
  description: string;
  duration_minutes: number;
  pass_percentage: number;
  is_published: number;
  question_count: number;
  best_score?: number | null;
  attempts_count?: number;
  active_attempt_id?: number | null;
}

export interface Chapter {
  id: number;
  chapter_number: number;
  title: string;
  description: string;
  syllabus_version: string;
  duration_minutes: number;
  pass_percentage: number;
  is_published: number;
  question_count: number;
  test_count?: number;
  syllabus_count?: number;
  material_count?: number;
  video_count?: number;
  tests?: MockTest[];
  resources?: ChapterResource[];
}

export interface Question {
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
}

export interface ChapterBreakdownItem {
  chapter_number: number;
  chapter_title: string;
  total_questions: number;
  correct_count: number;
  percentage: number;
}

export interface SimulatorInfo {
  simulator_number: number;
  title: string;
  description: string;
  total_questions: number;
  duration_minutes: number;
  pass_percentage: number;
  best_score: number | null;
  attempts_count: number;
  active_attempt_id: number | null;
}

export interface TestAttempt {
  id: number;
  user_id: number;
  chapter_id: number;
  test_id: number | null;
  exam_mode?: 'chapter' | 'simulator';
  simulator_number?: number | null;
  status: 'in_progress' | 'completed' | 'timed_out';
  started_at: string;
  expires_at: string;
  completed_at: string | null;
  total_questions: number;
  correct_count: number;
  score_percentage: number;
  passed: number;
  chapter_number: number;
  chapter_title: string;
  test_title?: string;
  syllabus_version: string;
  duration_minutes: number;
  pass_percentage: number;
}

export interface AttemptQuestionItem {
  question_id: number;
  selected_option: 'A' | 'B' | 'C' | 'D' | null;
  is_flagged: number;
  is_correct: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  k_level: string;
  correct_option?: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
}

export interface ChapterTestPerfItem {
  chapter_id: number;
  chapter_number: number;
  chapter_title: string;
  test_id: number;
  test_title: string;
  attempts_count: number;
  avg_score: number | null;
  pass_rate: number | null;
}

export interface SimulatorPerfItem {
  simulator_number: number;
  title: string;
  attempts_count: number;
  avg_score: number | null;
  pass_rate: number | null;
}

export interface ChapterParticipationItem {
  chapter_id: number;
  chapter_number: number;
  chapter_title: string;
  attempted_students: number;
  total_students: number;
  participation_percentage: number;
}

export interface ChapterStudentScoresResponse {
  chapter: { id: number; chapter_number: number; title: string };
  tests: Array<{ id: number; title: string }>;
  students: Array<{
    id: number;
    name: string;
    email: string;
    scores: Record<number, number | null>;
    attempted_tests: number;
    average_score: number | null;
  }>;
}

export interface RegisteredStudent {
  id: number;
  name: string;
  email: string;
  phone: string;
  avatar_url: string;
  created_at: string;
  attempts_count: number;
  avg_score: number | null;
}

export interface AdminOverview {
  stats: {
    total_chapters: number;
    total_tests: number;
    total_questions: number;
    total_students: number;
    total_attempts: number;
  };
  chapterTestPerformance?: ChapterTestPerfItem[];
  simulatorPerformance?: SimulatorPerfItem[];
  chapterParticipation?: ChapterParticipationItem[];
  registeredStudents?: RegisteredStudent[];
  recentAttempts: Array<{
    id: number;
    status: string;
    score_percentage: number;
    passed: number;
    total_questions: number;
    correct_count: number;
    completed_at: string;
    student_name: string;
    student_email: string;
    chapter_number: number;
    chapter_title: string;
    test_title: string | null;
  }>;
}
