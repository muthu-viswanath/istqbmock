import { db } from './db.ts';

interface SeedQuestion {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  k_level: string;
}

interface SeedChapter {
  chapter_number: number;
  title: string;
  description: string;
  syllabus_version: string;
  duration_minutes: number;
  pass_percentage: number;
  questions: SeedQuestion[];
}

const SAMPLE_CHAPTERS: SeedChapter[] = [
  {
    chapter_number: 1,
    title: 'Fundamentals of Testing',
    description:
      'What is testing, why testing is necessary, the seven testing principles, test process, and the psychology of testing.',
    syllabus_version: 'CTFL v4.0',
    duration_minutes: 10,
    pass_percentage: 65,
    questions: [
      {
        question_text: 'Which of the following is a typical objective of testing?',
        option_a: 'Proving that there are no remaining defects in the software',
        option_b: 'Evaluating work products such as requirements, user stories, designs, and code',
        option_c: 'Replacing the need for quality assurance activities',
        option_d: 'Ensuring that the project finishes ahead of the original schedule',
        correct_option: 'B',
        explanation:
          'Evaluating work products (static testing) and finding defects/failures are core test objectives. Testing cannot prove the absence of defects.',
        k_level: 'K1',
      },
      {
        question_text:
          'A programmer makes a mistake while writing a calculation function. This causes a fault in the source code, which leads to an incorrect invoice total when executed. Which term describes the programmer’s mistake?',
        option_a: 'Failure',
        option_b: 'Defect',
        option_c: 'Error',
        option_d: 'Root cause',
        correct_option: 'C',
        explanation:
          'A human action that produces an incorrect result is an error (mistake). That error may introduce a defect (fault/bug) in the code, which can cause a failure when executed.',
        k_level: 'K2',
      },
      {
        question_text:
          'Which testing principle explains why running the exact same set of test cases repeatedly will eventually stop finding new defects?',
        option_a: 'Exhaustive testing is impossible',
        option_b: 'Defects cluster together',
        option_c: 'Tests wear out',
        option_d: 'Absence-of-defects fallacy',
        correct_option: 'C',
        explanation:
          'The "Tests wear out" (formerly Pesticide Paradox) principle states that if the same tests are repeated over and over, they will no longer find new defects.',
        k_level: 'K2',
      },
      {
        question_text:
          'In which test activity are test conditions prioritized and transformed into high-level test cases and test charters?',
        option_a: 'Test analysis',
        option_b: 'Test design',
        option_c: 'Test implementation',
        option_d: 'Test execution',
        correct_option: 'B',
        explanation:
          'Test design elaborates test conditions into test cases and other testware such as test charters, coverage items, and test data requirements.',
        k_level: 'K2',
      },
      {
        question_text:
          'Which statement best reflects the "Absence-of-defects fallacy" principle?',
        option_a: 'Finding and fixing all defects guarantees the system is usable and meets user needs',
        option_b: 'Finding and fixing defects does not help if the built system does not fulfill user needs and expectations',
        option_c: 'Testing early in the SDLC reduces the cost of defect removal',
        option_d: 'A small number of modules usually contains most of the operational failures',
        correct_option: 'B',
        explanation:
          'Even if a system is thoroughly tested and has few or no defects, it can still be unusable or fail to satisfy business/user needs.',
        k_level: 'K2',
      },
    ],
  },
  {
    chapter_number: 2,
    title: 'Testing Throughout the SDLC',
    description:
      'Testing in the context of an SDLC, test levels, test types, and maintenance testing.',
    syllabus_version: 'CTFL v4.0',
    duration_minutes: 10,
    pass_percentage: 65,
    questions: [
      {
        question_text:
          'Which test level focuses primarily on testing the interfaces and interactions between integrated components or systems?',
        option_a: 'Component testing',
        option_b: 'Integration testing',
        option_c: 'System testing',
        option_d: 'Acceptance testing',
        correct_option: 'B',
        explanation:
          'Integration testing concentrates on interactions and interfaces between components or systems.',
        k_level: 'K1',
      },
      {
        question_text:
          'Which of the following is an example of a non-functional test type?',
        option_a: 'Verifying that a user can add an item to the shopping cart',
        option_b: 'Measuring whether the checkout API responds within 300 ms under 500 concurrent users',
        option_c: 'Checking that tax is calculated at 18% for eligible orders',
        option_d: 'Confirming that a deleted record is removed from the database',
        correct_option: 'B',
        explanation:
          'Performance efficiency (response time under load) is a non-functional quality characteristic.',
        k_level: 'K2',
      },
      {
        question_text: 'What is the primary purpose of regression testing?',
        option_a: 'To confirm that a specific defect fix actually resolved the reported failure',
        option_b: 'To verify that changes have not introduced unintended side effects in unchanged areas',
        option_c: 'To validate the system against business requirements before release',
        option_d: 'To evaluate the internal structure of newly written code',
        correct_option: 'B',
        explanation:
          'Regression testing checks that modifications (fixes, enhancements, environment changes) did not break existing, unchanged functionality. Confirmation testing verifies the fix itself.',
        k_level: 'K2',
      },
      {
        question_text:
          'Which of the following is a trigger for maintenance testing?',
        option_a: 'Initial requirement elicitation for a greenfield product',
        option_b: 'Migration of an operational application to a new cloud database platform',
        option_c: 'Writing unit tests during test-driven development (TDD)',
        option_d: 'Conducting a sprint retrospective',
        correct_option: 'B',
        explanation:
          'Maintenance testing is triggered by modifications, migrations, or retirement of an existing operational system.',
        k_level: 'K2',
      },
    ],
  },
  {
    chapter_number: 3,
    title: 'Static Testing',
    description:
      'Static testing basics, feedback and review process, review types, and roles in formal reviews.',
    syllabus_version: 'CTFL v4.0',
    duration_minutes: 8,
    pass_percentage: 65,
    questions: [
      {
        question_text:
          'Which of the following work products CANNOT be examined using static testing?',
        option_a: 'User stories and acceptance criteria',
        option_b: 'Source code analyzed by a linter',
        option_c: 'Runtime memory leaks observed during a 4-hour load test',
        option_d: 'Architecture diagrams and database schemas',
        correct_option: 'C',
        explanation:
          'Static testing evaluates work products without executing the software. Observing runtime memory leaks during execution is dynamic testing.',
        k_level: 'K2',
      },
      {
        question_text:
          'In a formal review, who is responsible for running the review meeting, mediating discussions, and ensuring the review objectives are met?',
        option_a: 'Author',
        option_b: 'Moderator (Facilitator)',
        option_c: 'Scribe (Recorder)',
        option_d: 'Manager',
        correct_option: 'B',
        explanation:
          'The moderator (facilitator) ensures the effective running of review meetings, including mediation, time management, and a safe environment.',
        k_level: 'K1',
      },
      {
        question_text:
          'Which review type is led by the author of the work product and is primarily aimed at finding defects, sharing knowledge, and building consensus?',
        option_a: 'Inspection',
        option_b: 'Walkthrough',
        option_c: 'Informal review',
        option_d: 'Audit',
        correct_option: 'B',
        explanation:
          'A walkthrough is typically led by the author to explain the work product, gather feedback, find defects, and achieve shared understanding.',
        k_level: 'K2',
      },
    ],
  },
  {
    chapter_number: 4,
    title: 'Test Analysis and Design',
    description:
      'Black-box, white-box, and experience-based test techniques, plus collaboration-based test approaches.',
    syllabus_version: 'CTFL v4.0',
    duration_minutes: 12,
    pass_percentage: 65,
    questions: [
      {
        question_text:
          'An online store offers free shipping for order totals of \$50 or more (inclusive). Orders under \$50 incur a shipping fee. Using 2-value boundary value analysis on the order total (in whole dollars), which pair of values tests the boundary?',
        option_a: '\$49 and \$50',
        option_b: '\$50 and \$51',
        option_c: '\$48 and \$52',
        option_d: '\$0 and \$50',
        correct_option: 'A',
        explanation:
          'The boundary is between <50 and >=50. In 2-value BVA for integer inputs, the boundary value (50) and its adjacent value in the other partition (49) are selected.',
        k_level: 'K3',
      },
      {
        question_text:
          'Which test technique is most suitable when system behavior depends on combinations of multiple input conditions and business rules?',
        option_a: 'State transition testing',
        option_b: 'Decision table testing',
        option_c: 'Statement testing',
        option_d: 'Error guessing',
        correct_option: 'B',
        explanation:
          'Decision table testing is ideal for capturing complex business logic involving combinations of conditions and resulting actions.',
        k_level: 'K2',
      },
      {
        question_text:
          'What does 100% branch coverage guarantee?',
        option_a: '100% path coverage',
        option_b: '100% statement coverage',
        option_c: 'Zero defects in the module',
        option_d: '100% requirements coverage',
        correct_option: 'B',
        explanation:
          '100% branch coverage subsumes 100% statement coverage (assuming no unreachable dead code), meaning every executable statement is also covered.',
        k_level: 'K2',
      },
      {
        question_text:
          'In exploratory testing, how are test design and test execution performed?',
        option_a: 'Tests are fully scripted weeks before execution',
        option_b: 'Tests are simultaneously designed, executed, and evaluated while learning about the test object',
        option_c: 'Tests are only executed by automated CI pipelines',
        option_d: 'Tests are derived strictly from source code control flow graphs',
        correct_option: 'B',
        explanation:
          'Exploratory testing combines simultaneous learning, test design, and test execution, often structured using session-based test management and test charters.',
        k_level: 'K2',
      },
    ],
  },
  {
    chapter_number: 5,
    title: 'Managing the Test Activities',
    description:
      'Test planning, risk management, test monitoring/control/completion, configuration management, and defect management.',
    syllabus_version: 'CTFL v4.0',
    duration_minutes: 10,
    pass_percentage: 65,
    questions: [
      {
        question_text:
          'Which of the following is an example of a product risk rather than a project risk?',
        option_a: 'Key test automation engineer leaves the team mid-sprint',
        option_b: 'The payment gateway module may miscalculate currency conversions',
        option_c: 'Test environment provisioning is delayed by two weeks',
        option_d: 'Vendor licensing costs exceed the QA budget',
        correct_option: 'B',
        explanation:
          'Product risks relate to the quality characteristics of the work product (e.g., functional correctness of currency conversion), whereas staffing, environment delays, and budget are project risks.',
        k_level: 'K2',
      },
      {
        question_text:
          'What is the purpose of exit criteria (Definition of Done) in test planning?',
        option_a: 'To define the preconditions required before testing can start',
        option_b: 'To define what conditions must be fulfilled to declare a test level or set of tests complete',
        option_c: 'To assign blame when defects escape to production',
        option_d: 'To estimate the salary budget for the testing team',
        correct_option: 'B',
        explanation:
          'Exit criteria define the conditions that must be met to conclude a specific test level or test activity.',
        k_level: 'K1',
      },
      {
        question_text:
          'Which information is MOST helpful to include in a defect report so a developer can reproduce the issue quickly?',
        option_a: 'The tester’s personal opinion on the developer’s coding style',
        option_b: 'Clear steps to reproduce, expected result, actual result, and environment details',
        option_c: 'The total number of hours spent writing the test plan',
        option_d: 'The project’s annual revenue forecast',
        correct_option: 'B',
        explanation:
          'Actionable defect reports provide reproduction steps, expected vs. actual results, severity/priority, and environment/build details.',
        k_level: 'K2',
      },
    ],
  },
  {
    chapter_number: 6,
    title: 'Test Tools',
    description:
      'Tool support for testing, benefits and risks of test automation.',
    syllabus_version: 'CTFL v4.0',
    duration_minutes: 8,
    pass_percentage: 65,
    questions: [
      {
        question_text:
          'Which of the following is a potential RISK of introducing test automation?',
        option_a: 'Reduction in repetitive manual regression work',
        option_b: 'Underestimating the effort required to maintain automated test scripts as the UI changes',
        option_c: 'More consistent execution of regression suites',
        option_d: 'Faster feedback in continuous integration pipelines',
        correct_option: 'B',
        explanation:
          'Unrealistic expectations and underestimating ongoing maintenance effort for test scripts and test data are classic risks of test automation.',
        k_level: 'K2',
      },
      {
        question_text:
          'Which category of test tool is primarily used to measure how much of the source code has been exercised by a test suite?',
        option_a: 'Defect management tool',
        option_b: 'Code coverage tool',
        option_c: 'Requirements management tool',
        option_d: 'Load generation tool',
        correct_option: 'B',
        explanation:
          'Coverage tools (a type of test execution/measurement tool) measure structural coverage such as statement and branch coverage.',
        k_level: 'K1',
      },
    ],
  },
];

export function seedIfEmpty() {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM chapters').get() as { count: number };
  if (countRow.count > 0) return;

  const insertChapter = db.prepare(`
    INSERT INTO chapters (chapter_number, title, description, syllabus_version, duration_minutes, pass_percentage, is_published)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);

  const insertQuestion = db.prepare(`
    INSERT INTO questions (chapter_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, k_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN;');
  try {
    for (const ch of SAMPLE_CHAPTERS) {
      const result = insertChapter.run(
        ch.chapter_number,
        ch.title,
        ch.description,
        ch.syllabus_version,
        ch.duration_minutes,
        ch.pass_percentage
      );
      const chapterId = Number(result.lastInsertRowid);
      for (const q of ch.questions) {
        insertQuestion.run(
          chapterId,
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
    }
    db.exec('COMMIT;');
    console.log('Seeded 6 ISTQB CTFL v4.0 chapters with sample questions.');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
