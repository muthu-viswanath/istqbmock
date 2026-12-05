export interface SyllabusSection {
  code: string;
  title: string;
  subtopics?: Array<{
    code: string;
    title: string;
  }>;
}

export interface ChapterSyllabus {
  chapterNumber: number;
  title: string;
  sections: SyllabusSection[];
}

export const CTFL_V4_SYLLABUS: Record<number, ChapterSyllabus> = {
  1: {
    chapterNumber: 1,
    title: 'Fundamentals of Testing',
    sections: [
      {
        code: '1.1.',
        title: 'What is Testing?',
        subtopics: [
          { code: '1.1.1.', title: 'Test Objectives' },
          { code: '1.1.2.', title: 'Testing and Debugging' },
        ],
      },
      {
        code: '1.2.',
        title: 'Why is Testing Necessary?',
        subtopics: [
          { code: '1.2.1.', title: 'Testing’s Contributions to Success' },
          { code: '1.2.2.', title: 'Testing and Quality Assurance (QA)' },
          { code: '1.2.3.', title: 'Errors, Defects, Failures, and Root Causes' },
        ],
      },
      {
        code: '1.3.',
        title: 'Testing Principles',
      },
      {
        code: '1.4.',
        title: 'Test Activities, Testware and Test Roles',
        subtopics: [
          { code: '1.4.1.', title: 'Test Activities and Tasks' },
          { code: '1.4.2.', title: 'Test Process in Context' },
          { code: '1.4.3.', title: 'Testware' },
          { code: '1.4.4.', title: 'Traceability between the Test Basis and Testware' },
          { code: '1.4.5.', title: 'Roles in Testing' },
        ],
      },
      {
        code: '1.5.',
        title: 'Essential Skills and Good Practices in Testing',
        subtopics: [
          { code: '1.5.1.', title: 'Generic Skills Required for Testing' },
          { code: '1.5.2.', title: 'Whole Team Approach' },
          { code: '1.5.3.', title: 'Independence of Testing' },
        ],
      },
    ],
  },
  2: {
    chapterNumber: 2,
    title: 'Testing Throughout the Software Development Lifecycle',
    sections: [
      {
        code: '2.1.',
        title: 'Testing in the Context of a Software Development Lifecycle',
        subtopics: [
          { code: '2.1.1.', title: 'Impact of the Software Development Lifecycle on Testing' },
          { code: '2.1.2.', title: 'Software Development Lifecycle and Good Testing Practices' },
          { code: '2.1.3.', title: 'Testing as a Driver for Software Development' },
          { code: '2.1.4.', title: 'DevOps and Testing' },
          { code: '2.1.5.', title: 'Shift-Left Approach' },
          { code: '2.1.6.', title: 'Retrospectives and Process Improvement' },
        ],
      },
      {
        code: '2.2.',
        title: 'Test Levels and Test Types',
        subtopics: [
          { code: '2.2.1.', title: 'Test Levels' },
          { code: '2.2.2.', title: 'Test Types' },
          { code: '2.2.3.', title: 'Confirmation Testing and Regression Testing' },
        ],
      },
      {
        code: '2.3.',
        title: 'Maintenance Testing',
      },
    ],
  },
  3: {
    chapterNumber: 3,
    title: 'Static Testing',
    sections: [
      {
        code: '3.1.',
        title: 'Static Testing Basics',
        subtopics: [
          { code: '3.1.1.', title: 'Work Products Examinable by Static Testing' },
          { code: '3.1.2.', title: 'Value of Static Testing' },
          { code: '3.1.3.', title: 'Differences between Static Testing and Dynamic Testing' },
        ],
      },
      {
        code: '3.2.',
        title: 'Feedback and Review Process',
        subtopics: [
          { code: '3.2.1.', title: 'Benefits of Early and Frequent Stakeholder Feedback' },
          { code: '3.2.2.', title: 'Review Process Activities' },
          { code: '3.2.3.', title: 'Roles and Responsibilities in Reviews' },
          { code: '3.2.4.', title: 'Review Types' },
          { code: '3.2.5.', title: 'Success Factors for Reviews' },
        ],
      },
    ],
  },
  4: {
    chapterNumber: 4,
    title: 'Test Analysis and Design',
    sections: [
      {
        code: '4.1.',
        title: 'Test Techniques Overview',
      },
      {
        code: '4.2.',
        title: 'Black-Box Test Techniques',
        subtopics: [
          { code: '4.2.1.', title: 'Equivalence Partitioning' },
          { code: '4.2.2.', title: 'Boundary Value Analysis' },
          { code: '4.2.3.', title: 'Decision Table Testing' },
          { code: '4.2.4.', title: 'State Transition Testing' },
        ],
      },
      {
        code: '4.3.',
        title: 'White-Box Test Techniques',
        subtopics: [
          { code: '4.3.1.', title: 'Statement Testing and Statement Coverage' },
          { code: '4.3.2.', title: 'Branch Testing and Branch Coverage' },
          { code: '4.3.3.', title: 'The Value of White-box Testing' },
        ],
      },
      {
        code: '4.4.',
        title: 'Experience-based Test Techniques',
        subtopics: [
          { code: '4.4.1.', title: 'Error Guessing' },
          { code: '4.4.2.', title: 'Exploratory Testing' },
          { code: '4.4.3.', title: 'Checklist-Based Testing' },
        ],
      },
      {
        code: '4.5.',
        title: 'Collaboration-based Test Approaches',
        subtopics: [
          { code: '4.5.1.', title: 'Collaborative User Story Writing' },
          { code: '4.5.2.', title: 'Acceptance Criteria' },
          { code: '4.5.3.', title: 'Acceptance Test-driven Development (ATDD)' },
        ],
      },
    ],
  },
  5: {
    chapterNumber: 5,
    title: 'Managing the Test Activities',
    sections: [
      {
        code: '5.1.',
        title: 'Test Planning',
        subtopics: [
          { code: '5.1.1.', title: 'Purpose and Content of a Test Plan' },
          { code: '5.1.2.', title: "Tester's Contribution to Iteration and Release Planning" },
          { code: '5.1.3.', title: 'Entry Criteria and Exit Criteria' },
          { code: '5.1.4.', title: 'Estimation Techniques' },
          { code: '5.1.5.', title: 'Test Case Prioritization' },
          { code: '5.1.6.', title: 'Test Pyramid' },
          { code: '5.1.7.', title: 'Testing Quadrants' },
        ],
      },
      {
        code: '5.2.',
        title: 'Risk Management',
        subtopics: [
          { code: '5.2.1.', title: 'Risk Definition and Risk Attributes' },
          { code: '5.2.2.', title: 'Project Risks and Product Risks' },
          { code: '5.2.3.', title: 'Product Risk Analysis' },
          { code: '5.2.4.', title: 'Product Risk Control' },
        ],
      },
      {
        code: '5.3.',
        title: 'Test Monitoring, Test Control and Test Completion',
        subtopics: [
          { code: '5.3.1.', title: 'Metrics used in Testing' },
          { code: '5.3.2.', title: 'Purpose, Content and Audience for Test Reports' },
          { code: '5.3.3.', title: 'Communicating the Status of Testing' },
        ],
      },
      {
        code: '5.4.',
        title: 'Configuration Management',
      },
      {
        code: '5.5.',
        title: 'Defect Management',
      },
    ],
  },
  6: {
    chapterNumber: 6,
    title: 'Test Tools',
    sections: [
      {
        code: '6.1.',
        title: 'Tool Support for Testing',
      },
      {
        code: '6.2.',
        title: 'Benefits and Risks of Test Automation',
      },
    ],
  },
};
