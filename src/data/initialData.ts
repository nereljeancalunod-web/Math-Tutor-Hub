import { Student, LessonPackage, Lesson, AppSettings, ScheduleProposal, StudentProgressReport } from '../types';

export const defaultSettings: AppSettings = {
  adminEmail: '',
  tutorEmail: '',
  tutorName: 'Teacher Nerel',
  businessName: "Engr. Nerel's Academy",
  timezone: 'Asia/Manila',
  currency: '₱',
  currencyCode: 'PHP',
  autoGenerateMeet: true,
  defaultDuration: 1.0,
  defaultFee: 350,
  defaultHourlyRate: 350,
  calendarId: 'primary',
};

// Production Clean Initial State (ZERO fake records)
export const demoStudents: Student[] = [];
export const demoPackages: LessonPackage[] = [];
export const demoLessons: Lesson[] = [];
export const demoProposals: ScheduleProposal[] = [];
export const demoProgressReports: StudentProgressReport[] = [];

export const initialStudents: Student[] = [];
export const initialPackages: LessonPackage[] = [];
export const initialLessons: Lesson[] = [];
export const initialProposals: ScheduleProposal[] = [];
export const initialProgressReports: StudentProgressReport[] = [];
