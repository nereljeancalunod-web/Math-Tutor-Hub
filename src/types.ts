export type PaymentStatus = 'PAID' | 'UNPAID' | 'PENDING';
export type StudentStatus = 'Active' | 'Archived';
export type LessonStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'Cancellation Requested';
export type PackageStatus = 'Active' | 'Completed' | 'Cancelled';
export type ProposalStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled';

export interface User {
  userId: string;
  name: string;
  email: string;
  businessName?: string;
  createdAt: string;
}

export type TopicStatus = 'Planned' | 'In Progress' | 'Completed' | 'Needs Review';
export type FutureTopicStatus = 'Planned' | 'Next' | 'In Progress' | 'Completed';
export type TopicPriority = 'Low' | 'Medium' | 'High';
export type ReportPeriodType = 'weekly' | 'monthly';

export interface AssessmentColumnDef {
  id: string;
  name: string; // e.g. "Exam 1", "Quiz 1", "Unit Test"
}

export interface AssessmentItem {
  id: string;
  name: string; // e.g. "Exam 1", "Quiz 1", "Unit Test"
  score?: number; // e.g. 18
  totalScore?: number; // e.g. 20
  percentage: number; // e.g. 90 (0 to 100)
  date?: string; // YYYY-MM-DD
}

export interface TopicProgressItem {
  id: string;
  topicName: string; // e.g. "Fractions", "Algebra"
  status?: TopicStatus; // e.g. "Completed", "In Progress"
  assessments: AssessmentItem[];
  averagePercentage?: number; // Automatically calculated average of valid assessments
  notes?: string; // Optional private topic note
}

export interface FutureTopicItem {
  id: string;
  topicName: string;
  description?: string;
  priority?: TopicPriority;
  status?: FutureTopicStatus;
  targetDate?: string; // YYYY-MM-DD or timeframe
}

export interface StudentProgressReport {
  id: string;
  ownerUserId?: string;
  studentId: string;
  subject: string; // e.g. "Mathematics", "English", "Science", custom
  periodType: ReportPeriodType; // 'weekly' | 'monthly'
  periodLabel: string; // e.g. "August 24–30, 2026" or "August 2026"
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  monthYear?: string; // YYYY-MM
  numberOfClasses?: number; // Manually editable reporting field for classes in this period (e.g. 2 for weekly, 7 for monthly)
  selectedWeeklyReportIds?: string[]; // IDs of referenced source weekly reports (for monthly reports)
  assessmentColumns?: AssessmentColumnDef[]; // Customizable dynamic assessment columns
  topics: TopicProgressItem[];
  futureTopics: FutureTopicItem[];
  overallAverage?: number; // Calculated overall assessment average
  quickParentNote?: string; // Short parent-friendly summary note (1-3 sentences)
  parentComment?: string; // Optional parent-facing feedback
  privateTeacherNotes?: string; // Teacher-only private notes (NEVER shown in parent portal)
  sharedWithParent: boolean; // default true
  shareToken?: string; // Unique non-guessable secure token for public parent view link
  sharedAt?: string; // ISO date string when link was generated / shared
  createdAt: string;
  updatedAt: string;
}

export interface PublicProgressReportData {
  report: StudentProgressReport;
  student: {
    id?: string;
    name: string;
    grade?: string;
    subject?: string;
  };
  tutorInfo: {
    name?: string;
    businessName?: string;
    email?: string;
    timezone?: string;
    currency?: string;
  };
  referencedWeeklyReports?: Array<{
    id: string;
    periodLabel: string;
    numberOfClasses?: number;
    shareToken?: string;
    isShared: boolean;
  }>;
}

export interface Student {
  id: string;
  ownerUserId?: string;
  name: string;
  email: string;
  grade: string;
  subject: string; // Primary subject
  subjects?: string[]; // Multiple subjects enrolled (e.g. ['Mathematics', 'English', 'Science'])
  notes?: string;
  teacherFocusNote?: string; // Small note telling the teacher to focus on improving specific topics with low scores from the last 2 weeks
  portalToken: string;
  status: StudentStatus;
  country?: string; // e.g. 'United Arab Emirates' or 'Philippines'
  countryCode?: string; // e.g. 'AE'
  city?: string; // e.g. 'Dubai'
  timeZone?: string; // Preferred student IANA timezone e.g. 'Asia/Dubai', 'Europe/London'
  createdAt: string; // ISO date string
}

export interface LessonPackage {
  id: string;
  ownerUserId?: string;
  studentId: string;
  packageName: string;
  totalHours: number;
  usedHours: number;
  remainingHours: number;
  price: number;
  discount?: number;
  paymentStatus: PaymentStatus;
  purchaseDate: string; // YYYY-MM-DD
  status: PackageStatus;
  notes?: string;
}

export interface Lesson {
  id: string;
  ownerUserId?: string;
  studentId: string;
  calendarEventId: string;
  title: string;
  date: string; // YYYY-MM-DD (in tutor's local timezone for reference)
  startTime: string; // e.g. "19:00"
  duration: number; // e.g. 1.0 (hours)
  startUtc?: string; // Full ISO 8601 UTC timestamp e.g. "2026-08-30T11:00:00.000Z"
  endUtc?: string; // Full ISO 8601 UTC timestamp
  tutorTimeZone?: string; // e.g. "Asia/Manila"
  studentTimeZone?: string; // e.g. "Europe/London"
  fee: number;
  paymentStatus: PaymentStatus;
  packageDeduction: boolean;
  packageId?: string;
  googleMeetUrl: string;
  status: LessonStatus;
  completedAt?: string;
  notes?: string;
  cancellationReason?: string;
  cancellationRequestedAt?: string;
  cancellationRequestedBy?: 'student' | 'tutor';
  cancelledAt?: string;
  cancelledBy?: 'student' | 'tutor';
  proposalId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleProposal {
  id: string;
  ownerUserId?: string;
  studentId: string;
  proposedDate: string; // Student's local date YYYY-MM-DD
  proposedTime: string; // Student's local time HH:mm (24h)
  duration: number; // e.g. 1.0
  studentTimeZone: string; // e.g. "Europe/London"
  tutorTimeZone: string; // e.g. "Asia/Manila"
  startUtc: string; // ISO 8601 UTC
  endUtc: string; // ISO 8601 UTC
  message?: string;
  status: ProposalStatus;
  rejectionReason?: string;
  createdLessonId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  ownerUserId?: string;
  adminEmail: string;
  tutorName?: string;
  tutorEmail?: string;
  businessName?: string;
  timezone: string;
  currency: string;
  currencyCode?: string;
  autoGenerateMeet?: boolean;
  defaultDuration?: number;
  defaultFee?: number;
  defaultHourlyRate?: number;
  calendarId?: string;
  gasWebAppUrl?: string;
}

export interface HomeworkTopicConfig {
  id: string;
  name: string; // e.g., "Quadratic Equations by Factoring"
  itemCount: number; // e.g., 5
  difficulty?: 'Easy' | 'Medium' | 'Challenging' | 'Mixed';
  notes?: string; // e.g., "Focus on a > 1"
}

export interface HomeworkQuestion {
  id: string;
  topicId?: string;
  topicName: string;
  questionNumber: number;
  questionText: string;
  subQuestions?: string[]; // e.g. ["a) Find the discriminant", "b) State the number of real solutions"]
  points: number;
  difficulty?: 'Easy' | 'Medium' | 'Challenging';
  bookCitation?: string; // e.g. "Modeled after Stewart Calculus 8th Ed, Ch. 2.1 #14"
  answer: string; // Final answer e.g. "x = 4 or x = -2"
  stepByStepSolution: string; // Step 1: ..., Step 2: ...
  answerSpaceLines?: number; // Estimated lines of blank space for student work in docx
}

export interface HomeworkAssignment {
  id: string;
  ownerUserId?: string;
  title: string;
  studentId: string;
  studentName: string;
  studentGrade?: string;
  subject: string;
  bookName: string;
  bookUnitOrChapter?: string;
  topics: HomeworkTopicConfig[];
  questions: HomeworkQuestion[];
  instructions?: string;
  totalPoints: number;
  dateAssigned: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: 'Draft' | 'Assigned' | 'Submitted' | 'Graded';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ActiveTab = 'dashboard' | 'calendar' | 'students' | 'lessons' | 'homework' | 'gas_deployment' | 'student_portal' | 'settings';

export interface CloudDataPayload {
  students: Student[];
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  homework?: HomeworkAssignment[];
  settings: AppSettings;
}

