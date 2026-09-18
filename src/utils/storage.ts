import { Student, LessonPackage, Lesson, AppSettings, ScheduleProposal, StudentProgressReport, HomeworkAssignment, CloudDataPayload } from '../types';
import { defaultSettings } from '../data/initialData';

export interface UserCacheData {
  students?: Student[];
  packages?: LessonPackage[];
  lessons?: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  homework?: HomeworkAssignment[];
  settings?: AppSettings;
  timestamp?: string;
}

const CACHE_PREFIX = 'tutor_hub_cache_';

export function getTutorLocalCache(userId: string): UserCacheData | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    return JSON.parse(raw) as UserCacheData;
  } catch (e) {
    console.warn(`Failed to read local cache for user ${userId}`, e);
    return null;
  }
}

export function setTutorLocalCache(userId: string, data: Partial<UserCacheData>, overwrite: boolean = false): void {
  if (!userId) return;
  try {
    const existing = overwrite ? {} : (getTutorLocalCache(userId) || {});
    const updated: UserCacheData = {
      ...existing,
      ...data,
      timestamp: new Date().toISOString(),
    };
    localStorage.setItem(`${CACHE_PREFIX}${userId}`, JSON.stringify(updated));
  } catch (e) {
    console.warn(`Failed to set local cache for user ${userId}`, e);
  }
}

export function clearTutorLocalCache(userId?: string): void {
  try {
    if (userId) {
      localStorage.removeItem(`${CACHE_PREFIX}${userId}`);
    } else {
      // Clear all tutor caches
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith(CACHE_PREFIX) || key.startsWith('math_tutor_') || key.startsWith('tutor_hub_')) {
          localStorage.removeItem(key);
        }
      });
    }
  } catch (e) {
    console.warn('Error clearing tutor local cache', e);
  }
}

export function loadSettings(userId?: string): AppSettings {
  if (userId) {
    const cache = getTutorLocalCache(userId);
    if (cache?.settings) return cache.settings;
  }
  return defaultSettings;
}

export function saveSettings(settings: AppSettings, userId?: string): void {
  if (userId) {
    setTutorLocalCache(userId, { settings });
  }
}

export function loadStudents(userId?: string): Student[] {
  if (userId) {
    const cache = getTutorLocalCache(userId);
    if (cache?.students) return cache.students;
  }
  return [];
}

export function saveStudents(students: Student[], userId?: string): void {
  if (userId) {
    setTutorLocalCache(userId, { students });
  }
}

export function loadPackages(userId?: string): LessonPackage[] {
  if (userId) {
    const cache = getTutorLocalCache(userId);
    if (cache?.packages) return cache.packages;
  }
  return [];
}

export function savePackages(packages: LessonPackage[], userId?: string): void {
  if (userId) {
    setTutorLocalCache(userId, { packages });
  }
}

export function loadLessons(userId?: string): Lesson[] {
  if (userId) {
    const cache = getTutorLocalCache(userId);
    if (cache?.lessons) return cache.lessons;
  }
  return [];
}

export function saveLessons(lessons: Lesson[], userId?: string): void {
  if (userId) {
    setTutorLocalCache(userId, { lessons });
  }
}

export function loadProposals(userId?: string): ScheduleProposal[] {
  if (userId) {
    const cache = getTutorLocalCache(userId);
    if (cache?.proposals) return cache.proposals;
  }
  return [];
}

export function saveProposals(proposals: ScheduleProposal[], userId?: string): void {
  if (userId) {
    setTutorLocalCache(userId, { proposals });
  }
}

export function loadProgressReports(userId?: string): StudentProgressReport[] {
  if (userId) {
    const cache = getTutorLocalCache(userId);
    if (cache?.progressReports) return cache.progressReports;
  }
  return [];
}

export function saveProgressReports(reports: StudentProgressReport[], userId?: string): void {
  if (userId) {
    setTutorLocalCache(userId, { progressReports: reports });
  }
}

// Generate unique Google Meet URL with 3-segment code (xxx-yyyy-zzz)
export function generateGoogleMeetLink(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  const seg1 = Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  const seg2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  const seg3 = Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `https://meet.google.com/${seg1}-${seg2}-${seg3}`;
}

export function generatePortalToken(): string {
  const chars = '0123456789abcdef';
  return Array.from({ length: 16 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

// Recalculate package balances for a student given all lessons:
// The number of hours remaining reflects how many hours are not yet used in the package.
// It is the total hours of bought packages minus the hours of lessons done (status === 'Completed').
export function syncPackageBalances(studentId: string, packages: LessonPackage[], lessons: Lesson[]): LessonPackage[] {
  // Lessons done = lessons with status 'Completed' (and package deduction not explicitly opted-out)
  const studentCompletedLessons = lessons.filter(
    (l) => l && l.studentId === studentId && l.status === 'Completed' && l.packageDeduction !== false
  );
  
  let hoursToDeduct = studentCompletedLessons.reduce(
    (acc, curr) => acc + (Number(curr.duration) > 0 ? Number(curr.duration) : 1),
    0
  );
  
  // Separate target student packages and others
  const otherPkgs = packages.filter((p) => p && p.studentId !== studentId);
  const studentPkgs = packages.filter((p) => p && p.studentId === studentId);

  // Allocate completed lesson hours across student packages in purchase order
  let remainingHoursToDeduct = hoursToDeduct;
  const updatedStudentPkgs = studentPkgs.map((pkg) => {
    const cap = Number(pkg.totalHours || 0);
    let used = 0;
    
    if (remainingHoursToDeduct >= cap) {
      used = cap;
      remainingHoursToDeduct -= cap;
    } else {
      used = remainingHoursToDeduct;
      remainingHoursToDeduct = 0;
    }
    
    const remaining = Math.max(0, cap - used);
    const status = remaining <= 0 ? 'Completed' : 'Active';
    
    return {
      ...pkg,
      usedHours: used,
      remainingHours: remaining,
      status: status as LessonPackage['status'],
    };
  });

  return [...otherPkgs, ...updatedStudentPkgs];
}

// Export tutor data for complete offline backup
export function exportTutorBackupData(data: {
  students: Student[];
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  settings: AppSettings;
}): void {
  const backup = {
    version: '2.1.0',
    exportDate: new Date().toISOString(),
    ...data,
  };
  const jsonStr = JSON.stringify(backup, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tutor-hub-backup-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Clear local cache cleanly without touching server
export function clearLocalCache(): void {
  clearTutorLocalCache();
}



