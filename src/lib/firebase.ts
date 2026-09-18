import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  onAuthStateChanged,
  updateProfile,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore,
  doc, 
  getDoc, 
  setDoc, 
  deleteDoc, 
  collection, 
  getDocs, 
  query, 
  where,
  getDocFromServer,
  writeBatch,
  onSnapshot,
  runTransaction,
  Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { User, Student, LessonPackage, Lesson, AppSettings, ScheduleProposal, StudentProgressReport, HomeworkAssignment } from '../types';

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
const customDbId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

let firestoreInstance;
try {
  firestoreInstance = customDbId 
    ? initializeFirestore(app, { ignoreUndefinedProperties: true }, customDbId)
    : initializeFirestore(app, { ignoreUndefinedProperties: true });
} catch {
  firestoreInstance = customDbId ? getFirestore(app, customDbId) : getFirestore(app);
}
export const db = firestoreInstance;

/**
 * Deeply strips undefined keys and nested undefined properties so Firestore operations never fail.
 */
export function sanitizeForFirestore<T>(val: T): T {
  if (val === null || val === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof val === 'object' && val !== null) {
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        clean[k] = sanitizeForFirestore(v);
      }
    }
    return clean as T;
  }
  return val;
}

// Error logging helper following Firebase guidelines
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
  TRANSACTION = 'transaction',
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Test server connectivity on startup without blocking
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, '_connection_test', 'ping'));
    return true;
  } catch (error) {
    // Expected to catch not-found or offline without breaking
    return true;
  }
}

// ==========================================
// AUTHENTICATION SERVICES
// ==========================================

export async function firebaseRegisterUser(params: {
  name: string;
  email: string;
  password: string;
  businessName?: string;
}): Promise<{ user: User }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, params.password);
  const fbUser = cred.user;

  const displayName = params.name.trim();
  await updateProfile(fbUser, { displayName });

  const businessName = params.businessName?.trim() || `${displayName}'s Math Tutoring`;
  const defaultSettings: AppSettings = {
    businessName,
    tutorName: displayName,
    tutorEmail: normalizedEmail,
    adminEmail: normalizedEmail,
    timezone: 'Asia/Manila',
    currency: '₱',
    currencyCode: 'PHP',
    autoGenerateMeet: true,
    defaultDuration: 1.0,
    defaultFee: 350,
    defaultHourlyRate: 350,
    calendarId: 'primary',
  };

  const userDoc = {
    userId: fbUser.uid,
    name: displayName,
    email: normalizedEmail,
    businessName,
    createdAt: new Date().toISOString(),
    settings: defaultSettings,
  };

  // Save profile and clean initial settings (zero fake records)
  await setDoc(doc(db, 'users', fbUser.uid), userDoc, { merge: true });

  const appUser: User = {
    userId: fbUser.uid,
    name: displayName,
    email: normalizedEmail,
    businessName,
    createdAt: userDoc.createdAt,
  };

  return { user: appUser };
}

export async function firebaseLoginUser(email: string, password: string): Promise<{ user: User }> {
  const normalizedEmail = email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
  const fbUser = cred.user;

  const name = fbUser.displayName || normalizedEmail.split('@')[0];
  const appUser: User = {
    userId: fbUser.uid,
    name,
    email: normalizedEmail,
    businessName: `${name}'s Math Tutoring`,
    createdAt: new Date().toISOString(),
  };

  // Ensure user doc exists without overwriting real settings
  try {
    const snap = await getDoc(doc(db, 'users', fbUser.uid));
    if (!snap.exists()) {
      const defaultSettings: AppSettings = {
        businessName: `${name}'s Math Tutoring`,
        tutorName: name,
        tutorEmail: normalizedEmail,
        adminEmail: normalizedEmail,
        timezone: 'Asia/Manila',
        currency: '₱',
        currencyCode: 'PHP',
        autoGenerateMeet: true,
        defaultDuration: 1.0,
        defaultFee: 350,
        defaultHourlyRate: 350,
        calendarId: 'primary',
      };
      await setDoc(doc(db, 'users', fbUser.uid), {
        userId: fbUser.uid,
        name,
        email: normalizedEmail,
        businessName: `${name}'s Math Tutoring`,
        createdAt: new Date().toISOString(),
        settings: defaultSettings,
      }, { merge: true });
    }
  } catch (err) {
    console.warn('User doc initialization check note:', err);
  }

  return { user: appUser };
}

export async function firebaseSendPasswordReset(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  await sendPasswordResetEmail(auth, normalizedEmail);
}

export async function firebaseSignOut(): Promise<void> {
  await signOut(auth);
}

export async function firebaseEnsureAuthUser(email: string, password: string, displayName?: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    await signInWithEmailAndPassword(auth, normalizedEmail, password);
  } catch (err: any) {
    if (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-credential') {
      try {
        const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
        if (displayName && cred.user) {
          await updateProfile(cred.user, { displayName });
        }
      } catch (createErr) {
        console.warn('firebaseEnsureAuthUser sync note:', createErr);
      }
    }
  }
}

// ==========================================
// REAL-TIME FIRESTORE SUBSCRIPTIONS
// Ensures multi-tab and multi-device live sync
// ==========================================

export interface UserDataCallbacks {
  onSettingsChange?: (settings: AppSettings, profile: { name: string; businessName: string; email: string }) => void;
  onStudentsChange?: (students: Student[]) => void;
  onPackagesChange?: (packages: LessonPackage[]) => void;
  onLessonsChange?: (lessons: Lesson[]) => void;
  onProposalsChange?: (proposals: ScheduleProposal[]) => void;
  onProgressReportsChange?: (reports: StudentProgressReport[]) => void;
  onHomeworkChange?: (homework: HomeworkAssignment[]) => void;
  onError?: (error: Error) => void;
}

export function subscribeToUserData(userId: string, callbacks: UserDataCallbacks): () => void {
  // Only connect Firestore real-time listeners if Firebase Auth is currently active
  const currentFbUser = auth.currentUser;
  if (!currentFbUser) {
    return () => {};
  }
  const activeUid = currentFbUser.uid;

  const unsubs: Unsubscribe[] = [];

  // 1. Settings and Profile Document
  try {
    const userDocRef = doc(db, 'users', activeUid);
    const unsubUser = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const profile = {
            name: data.name || 'Tutor',
            businessName: data.businessName || `${data.name || 'Tutor'}'s Math Tutoring`,
            email: data.email || '',
          };
          if (data.settings && callbacks.onSettingsChange) {
            callbacks.onSettingsChange(data.settings as AppSettings, profile);
          }
        }
      },
      (err) => {
        console.warn(`Real-time user settings snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubUser);
  } catch (err) {
    console.warn('Failed to setup user snapshot listener:', err);
  }

  // 2. Students Subcollection
  try {
    const studentsColRef = collection(db, 'users', activeUid, 'students');
    const unsubStudents = onSnapshot(
      studentsColRef,
      (snap) => {
        const students: Student[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Student));
        // Sort stably: Active first, then by creation date descending
        students.sort((a, b) => {
          if (a.status === 'Active' && b.status !== 'Active') return -1;
          if (a.status !== 'Active' && b.status === 'Active') return 1;
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
        callbacks.onStudentsChange?.(students);
      },
      (err) => {
        console.warn(`Real-time students snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubStudents);
  } catch (err) {
    console.warn('Failed to setup students snapshot listener:', err);
  }

  // 3. Packages Subcollection
  try {
    const packagesColRef = collection(db, 'users', activeUid, 'packages');
    const unsubPackages = onSnapshot(
      packagesColRef,
      (snap) => {
        const packages: LessonPackage[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as LessonPackage));
        packages.sort((a, b) => (b.purchaseDate || '').localeCompare(a.purchaseDate || ''));
        callbacks.onPackagesChange?.(packages);
      },
      (err) => {
        console.warn(`Real-time packages snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubPackages);
  } catch (err) {
    console.warn('Failed to setup packages snapshot listener:', err);
  }

  // 4. Lessons Subcollection
  try {
    const lessonsColRef = collection(db, 'users', activeUid, 'lessons');
    const unsubLessons = onSnapshot(
      lessonsColRef,
      (snap) => {
        const lessons: Lesson[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Lesson));
        // Sort by lesson date + time descending
        lessons.sort((a, b) => {
          const dtA = `${a.date || ''} ${a.startTime || ''}`;
          const dtB = `${b.date || ''} ${b.startTime || ''}`;
          return dtB.localeCompare(dtA);
        });
        callbacks.onLessonsChange?.(lessons);
      },
      (err) => {
        console.warn(`Real-time lessons snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubLessons);
  } catch (err) {
    console.warn('Failed to setup lessons snapshot listener:', err);
  }

  // 5. Proposals Subcollection
  try {
    const proposalsColRef = collection(db, 'users', activeUid, 'proposals');
    const unsubProposals = onSnapshot(
      proposalsColRef,
      (snap) => {
        const proposals: ScheduleProposal[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as ScheduleProposal));
        proposals.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        callbacks.onProposalsChange?.(proposals);
      },
      (err) => {
        console.warn(`Real-time proposals snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubProposals);
  } catch (err) {
    console.warn('Failed to setup proposals snapshot listener:', err);
  }

  // 6. Progress Reports Subcollection
  try {
    const reportsColRef = collection(db, 'users', activeUid, 'progressReports');
    const unsubReports = onSnapshot(
      reportsColRef,
      (snap) => {
        const reports: StudentProgressReport[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as StudentProgressReport));
        reports.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        callbacks.onProgressReportsChange?.(reports);
      },
      (err) => {
        console.warn(`Real-time progress reports snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubReports);
  } catch (err) {
    console.warn('Failed to setup progress reports snapshot listener:', err);
  }

  // 7. Homework Subcollection
  try {
    const homeworkColRef = collection(db, 'users', activeUid, 'homework');
    const unsubHomework = onSnapshot(
      homeworkColRef,
      (snap) => {
        const homework: HomeworkAssignment[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as HomeworkAssignment));
        homework.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        callbacks.onHomeworkChange?.(homework);
      },
      (err) => {
        console.warn(`Real-time homework snapshot note:`, err?.message || err);
        callbacks.onError?.(err);
      }
    );
    unsubs.push(unsubHomework);
  } catch (err) {
    console.warn('Failed to setup homework snapshot listener:', err);
  }

  return () => {
    unsubs.forEach((unsub) => {
      try {
        unsub();
      } catch (e) {
        // ignore cleanup error
      }
    });
  };
}

// ==========================================
// ONE-TIME USER DATA FETCH
// ==========================================

export async function loadTutorUserData(userId: string): Promise<{
  user: User;
  students: Student[];
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals: ScheduleProposal[];
  progressReports: StudentProgressReport[];
  settings: AppSettings;
} | null> {
  const currentFbUser = auth.currentUser;
  if (!currentFbUser) {
    return null;
  }
  const activeUid = currentFbUser.uid;
  try {
    const [
      userSnap,
      studentsSnap,
      packagesSnap,
      lessonsSnap,
      proposalsSnap,
      reportsSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'users', activeUid)),
      getDocs(collection(db, 'users', activeUid, 'students')),
      getDocs(collection(db, 'users', activeUid, 'packages')),
      getDocs(collection(db, 'users', activeUid, 'lessons')),
      getDocs(collection(db, 'users', activeUid, 'proposals')),
      getDocs(collection(db, 'users', activeUid, 'progressReports')),
    ]);

    let settings: AppSettings = {
      businessName: 'Math Tutoring Academy',
      tutorName: 'Tutor',
      tutorEmail: '',
      adminEmail: '',
      timezone: 'Asia/Manila',
      currency: '₱',
      currencyCode: 'PHP',
      autoGenerateMeet: true,
      defaultDuration: 1.0,
      defaultFee: 350,
      defaultHourlyRate: 350,
      calendarId: 'primary',
    };

    let user: User = {
      userId: activeUid,
      name: 'Tutor',
      email: '',
      businessName: 'Math Tutoring Academy',
      createdAt: new Date().toISOString(),
    };

    if (userSnap.exists()) {
      const data = userSnap.data();
      user = {
        userId: activeUid,
        name: data.name || 'Tutor',
        email: data.email || '',
        businessName: data.businessName || `${data.name || 'Tutor'}'s Math Tutoring`,
        createdAt: data.createdAt || new Date().toISOString(),
      };
      if (data.settings) {
        settings = { ...settings, ...data.settings };
      }
    }

    const students: Student[] = studentsSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Student));
    const packages: LessonPackage[] = packagesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as LessonPackage));
    const lessons: Lesson[] = lessonsSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Lesson));
    const proposals: ScheduleProposal[] = proposalsSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ScheduleProposal));
    const progressReports: StudentProgressReport[] = reportsSnap.docs.map((d) => ({ ...d.data(), id: d.id } as StudentProgressReport));

    return {
      user,
      students,
      packages,
      lessons,
      proposals,
      progressReports,
      settings,
    };
  } catch (err) {
    console.warn(`loadTutorUserData note:`, err);
    return null;
  }
}

// ==========================================
// ATOMIC PER-RECORD OPERATIONS (SINGLE DOCUMENTS)
// These replace dangerous full-dataset overwrites
// ==========================================

// Helper: Build a sanitized public snapshot of a progress report
export function buildSanitizedPublicReportSnapshot(
  report: StudentProgressReport,
  student?: { id?: string; name?: string; grade?: string; subject?: string },
  tutorSettings?: Partial<AppSettings>,
  referencedWeeklyReports?: Array<{ id: string; periodLabel: string; numberOfClasses?: number; shareToken?: string; isShared: boolean }>
) {
  return {
    id: report.id,
    studentId: report.studentId,
    studentName: student?.name || 'Student',
    grade: student?.grade || '',
    subject: report.subject || student?.subject || 'Mathematics',
    periodType: report.periodType,
    periodLabel: report.periodLabel,
    startDate: report.startDate || '',
    endDate: report.endDate || '',
    monthYear: report.monthYear || '',
    numberOfClasses: report.numberOfClasses ?? (report.periodType === 'weekly' ? 2 : 8),
    selectedWeeklyReportIds: report.selectedWeeklyReportIds || [],
    assessmentColumns: report.assessmentColumns || [],
    topics: (report.topics || []).map((t) => ({
      id: t.id,
      topicName: t.topicName,
      status: t.status,
      assessments: t.assessments || [],
      averagePercentage: t.averagePercentage,
    })),
    futureTopics: (report.futureTopics || []).map((ft) => ({
      id: ft.id,
      topicName: ft.topicName,
      status: ft.status,
      description: ft.description,
      targetDate: ft.targetDate,
    })),
    overallAverage: report.overallAverage,
    parentComment: report.parentComment || '',
    sharedWithParent: report.sharedWithParent !== false,
    shareToken: report.shareToken,
    sharedAt: report.sharedAt || new Date().toISOString(),
    createdAt: report.createdAt || new Date().toISOString(),
    updatedAt: report.updatedAt || new Date().toISOString(),
    tutorName: tutorSettings?.tutorName || 'Tutor',
    businessName: tutorSettings?.businessName || 'Tutoring Academy',
    tutorEmail: tutorSettings?.tutorEmail || '',
    timezone: tutorSettings?.timezone || 'Asia/Manila',
    currency: tutorSettings?.currency || '₱',
    currencyCode: tutorSettings?.currencyCode || 'PHP',
    referencedWeeklyReports: referencedWeeklyReports || [],
  };
}

// Helper: Build a sanitized public snapshot of the student portal
export function buildSanitizedPortalSnapshot(
  student: Student,
  packages: LessonPackage[] = [],
  lessons: Lesson[] = [],
  proposals: ScheduleProposal[] = [],
  progressReports: StudentProgressReport[] = [],
  settings?: AppSettings
) {
  // Sanitize student: remove private tutor notes
  const cleanStudent: Student = {
    id: student.id,
    name: student.name,
    email: student.email,
    grade: student.grade,
    subject: student.subject,
    subjects: student.subjects,
    notes: '',
    portalToken: student.portalToken,
    status: student.status,
    country: student.country,
    countryCode: student.countryCode,
    city: student.city,
    timeZone: student.timeZone,
    createdAt: student.createdAt,
  };

  // Sanitize progress reports: remove privateTeacherNotes and only include shared reports
  const cleanReports = progressReports
    .filter((r) => r.sharedWithParent !== false)
    .map((r) => {
      const { privateTeacherNotes, ...safeReport } = r;
      return safeReport as StudentProgressReport;
    });

  const cleanSettings: AppSettings = {
    businessName: settings?.businessName || 'Math Academy',
    tutorName: settings?.tutorName || 'Tutor',
    tutorEmail: settings?.tutorEmail || '',
    adminEmail: settings?.adminEmail || '',
    timezone: settings?.timezone || 'Asia/Manila',
    currency: settings?.currency || '₱',
    currencyCode: settings?.currencyCode || 'PHP',
    autoGenerateMeet: settings?.autoGenerateMeet ?? true,
    defaultDuration: settings?.defaultDuration ?? 1.0,
    defaultFee: settings?.defaultFee ?? 350,
    defaultHourlyRate: settings?.defaultHourlyRate ?? 350,
    calendarId: settings?.calendarId || 'primary',
  };

  const cleanPackages = (packages || []).map((p) => ({
    id: p.id,
    studentId: p.studentId,
    packageName: p.packageName,
    totalHours: p.totalHours,
    usedHours: p.usedHours,
    remainingHours: p.remainingHours,
    price: p.price,
    discount: p.discount,
    paymentStatus: p.paymentStatus,
    purchaseDate: p.purchaseDate,
    status: p.status,
    notes: p.notes,
  }));

  const cleanLessons = (lessons || []).map((l) => ({
    id: l.id,
    studentId: l.studentId,
    calendarEventId: l.calendarEventId,
    title: l.title,
    date: l.date,
    startTime: l.startTime,
    duration: l.duration,
    startUtc: l.startUtc,
    endUtc: l.endUtc,
    tutorTimeZone: l.tutorTimeZone,
    studentTimeZone: l.studentTimeZone,
    fee: l.fee,
    paymentStatus: l.paymentStatus,
    packageDeduction: l.packageDeduction,
    packageId: l.packageId,
    googleMeetUrl: l.googleMeetUrl,
    status: l.status,
    notes: l.notes,
    cancellationReason: l.cancellationReason,
    cancellationRequestedAt: l.cancellationRequestedAt,
    cancellationRequestedBy: l.cancellationRequestedBy,
    cancelledAt: l.cancelledAt,
    cancelledBy: l.cancelledBy,
    proposalId: l.proposalId,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  }));

  const cleanProposals = (proposals || []).map((prop) => ({
    id: prop.id,
    studentId: prop.studentId,
    proposedDate: prop.proposedDate,
    proposedTime: prop.proposedTime,
    duration: prop.duration,
    studentTimeZone: prop.studentTimeZone,
    tutorTimeZone: prop.tutorTimeZone,
    startUtc: prop.startUtc,
    endUtc: prop.endUtc,
    message: prop.message,
    status: prop.status,
    rejectionReason: prop.rejectionReason,
    createdLessonId: prop.createdLessonId,
    createdAt: prop.createdAt,
    updatedAt: prop.updatedAt,
  }));

  return {
    student: cleanStudent,
    packages: cleanPackages,
    lessons: cleanLessons,
    proposals: cleanProposals,
    progressReports: cleanReports,
    settings: cleanSettings,
  };
}

// Synchronize portal index snapshot for a single student
export async function syncPortalSnapshotForStudent(
  userId: string,
  studentId: string,
  options?: {
    student?: Student;
    packages?: LessonPackage[];
    lessons?: Lesson[];
    proposals?: ScheduleProposal[];
    progressReports?: StudentProgressReport[];
    settings?: AppSettings;
  }
): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || !studentId) return;

  try {
    let student = options?.student;
    if (!student) {
      const studentDoc = await getDoc(doc(db, 'users', activeUid, 'students', studentId));
      if (!studentDoc.exists()) return;
      student = { ...studentDoc.data(), id: studentDoc.id } as Student;
    }

    if (!student || !student.portalToken) return;

    let packages = options?.packages;
    let lessons = options?.lessons;
    let proposals = options?.proposals;
    let progressReports = options?.progressReports;
    let settings = options?.settings;

    if (!packages || !lessons || !proposals || !progressReports || !settings) {
      const [pkgSnap, lesSnap, propSnap, repSnap, userSnap] = await Promise.all([
        packages ? Promise.resolve(null) : getDocs(query(collection(db, 'users', activeUid, 'packages'), where('studentId', '==', studentId))),
        lessons ? Promise.resolve(null) : getDocs(query(collection(db, 'users', activeUid, 'lessons'), where('studentId', '==', studentId))),
        proposals ? Promise.resolve(null) : getDocs(query(collection(db, 'users', activeUid, 'proposals'), where('studentId', '==', studentId))),
        progressReports ? Promise.resolve(null) : getDocs(query(collection(db, 'users', activeUid, 'progressReports'), where('studentId', '==', studentId))),
        settings ? Promise.resolve(null) : getDoc(doc(db, 'users', activeUid)),
      ]);

      if (!packages && pkgSnap) {
        packages = pkgSnap.docs.map((d) => ({ ...d.data(), id: d.id } as LessonPackage));
      }
      if (!lessons && lesSnap) {
        lessons = lesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Lesson));
      }
      if (!proposals && propSnap) {
        proposals = propSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ScheduleProposal));
      }
      if (!progressReports && repSnap) {
        progressReports = repSnap.docs.map((d) => ({ ...d.data(), id: d.id } as StudentProgressReport));
      }
      if (!settings && userSnap && userSnap.exists()) {
        settings = (userSnap.data()?.settings || {}) as AppSettings;
      }
    }

    const publicSnapshot = buildSanitizedPortalSnapshot(
      student,
      packages || [],
      lessons || [],
      proposals || [],
      progressReports || [],
      settings
    );

    const portalIndexRef = doc(db, 'portal_index', student.portalToken);
    await setDoc(portalIndexRef, {
      token: student.portalToken,
      tutorUid: activeUid,
      studentId: student.id,
      publicSnapshot,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Failed to sync portal snapshot for student:', studentId, err);
  }
}

// Synchronize progress report index snapshot for a report
export async function syncProgressReportSnapshot(
  userId: string,
  report: StudentProgressReport,
  options?: {
    student?: Student;
    settings?: Partial<AppSettings>;
    referencedWeeklyReports?: Array<{ id: string; periodLabel: string; numberOfClasses?: number; shareToken?: string; isShared: boolean }>;
  }
): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || !report.shareToken) return;

  try {
    const isShared = report.sharedWithParent !== false;
    const indexDocRef = doc(db, 'progress_report_index', report.shareToken);

    if (!isShared) {
      await setDoc(
        indexDocRef,
        {
          token: report.shareToken,
          tutorUid: activeUid,
          studentId: report.studentId,
          reportId: report.id,
          isShared: false,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      // Sync student portal snapshot so the report is removed from portal view
      syncPortalSnapshotForStudent(activeUid, report.studentId).catch(() => {});
      return;
    }

    let student = options?.student;
    let settings = options?.settings;
    let referencedWeeklyReports = options?.referencedWeeklyReports;

    if (!student || !settings || (report.periodType === 'monthly' && report.selectedWeeklyReportIds?.length && !referencedWeeklyReports)) {
      const [studentSnap, userSnap] = await Promise.all([
        student ? Promise.resolve(null) : (report.studentId ? getDoc(doc(db, 'users', activeUid, 'students', report.studentId)) : Promise.resolve(null)),
        settings ? Promise.resolve(null) : getDoc(doc(db, 'users', activeUid)),
      ]);

      if (!student && studentSnap && studentSnap.exists()) {
        const s = studentSnap.data() as Student;
        student = { ...s, id: studentSnap.id };
      }

      if (!settings && userSnap && userSnap.exists()) {
        const u = userSnap.data();
        settings = u?.settings || {
          tutorName: u?.name || 'Tutor',
          businessName: u?.businessName || 'Tutoring Academy',
          tutorEmail: u?.email || '',
        };
      }

      if (report.periodType === 'monthly' && report.selectedWeeklyReportIds && report.selectedWeeklyReportIds.length > 0 && !referencedWeeklyReports) {
        referencedWeeklyReports = [];
        const weekDocs = await Promise.all(
          report.selectedWeeklyReportIds.map((wId) => getDoc(doc(db, 'users', activeUid, 'progressReports', wId)).catch(() => null))
        );
        for (const weekSnap of weekDocs) {
          if (weekSnap && weekSnap.exists()) {
            const wData = weekSnap.data() as StudentProgressReport;
            if (wData.sharedWithParent !== false && wData.shareToken) {
              referencedWeeklyReports.push({
                id: weekSnap.id,
                periodLabel: wData.periodLabel,
                numberOfClasses: wData.numberOfClasses || 2,
                shareToken: wData.shareToken,
                isShared: true,
              });
            }
          }
        }
      }
    }

    const publicSnapshot = buildSanitizedPublicReportSnapshot(
      report,
      student,
      settings,
      referencedWeeklyReports
    );

    await setDoc(indexDocRef, {
      token: report.shareToken,
      tutorUid: activeUid,
      studentId: report.studentId,
      reportId: report.id,
      isShared: true,
      publicSnapshot,
      updatedAt: new Date().toISOString(),
    });

    // Also update student's portal snapshot
    syncPortalSnapshotForStudent(activeUid, report.studentId).catch(() => {});
  } catch (err) {
    console.warn('Failed to sync progress report snapshot for token:', report.shareToken, err);
  }
}

export async function saveUserSettingsToFirestore(userId: string, settings: AppSettings): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const userDocRef = doc(db, 'users', activeUid);
    await setDoc(userDocRef, { 
      settings, 
      businessName: settings.businessName, 
      name: settings.tutorName,
      email: settings.tutorEmail 
    }, { merge: true });
  } catch (err) {
    console.warn(`saveUserSettingsToFirestore note:`, err);
  }
}

export async function saveStudentToFirestore(userId: string, student: Student): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const studentDocRef = doc(db, 'users', activeUid, 'students', student.id);
    const cleanStudent = sanitizeForFirestore({ ...student, ownerUserId: activeUid });
    await setDoc(studentDocRef, cleanStudent, { merge: true });

    // Sync public portal snapshot for instant student portal loading
    if (student.portalToken) {
      syncPortalSnapshotForStudent(activeUid, student.id, { student }).catch((e) => {
        console.warn('Background portal snapshot sync error:', e);
      });
    }
  } catch (err) {
    console.warn(`saveStudentToFirestore note:`, err);
  }
}

export async function deleteStudentFromFirestore(userId: string, studentId: string, portalToken?: string): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    await deleteDoc(doc(db, 'users', activeUid, 'students', studentId));
    if (portalToken) {
      await deleteDoc(doc(db, 'portal_index', portalToken)).catch(() => {});
    }
  } catch (err) {
    console.warn(`deleteStudentFromFirestore note:`, err);
  }
}

export async function savePackageToFirestore(userId: string, pkg: LessonPackage): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const packageDocRef = doc(db, 'users', activeUid, 'packages', pkg.id);
    await setDoc(packageDocRef, sanitizeForFirestore({ ...pkg, ownerUserId: activeUid }), { merge: true });

    // Refresh student portal snapshot
    if (pkg.studentId) {
      syncPortalSnapshotForStudent(activeUid, pkg.studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`savePackageToFirestore note:`, err);
  }
}

export async function deletePackageFromFirestore(userId: string, packageId: string, studentId?: string): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    await deleteDoc(doc(db, 'users', activeUid, 'packages', packageId));
    if (studentId) {
      syncPortalSnapshotForStudent(activeUid, studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`deletePackageFromFirestore note:`, err);
  }
}

export async function saveLessonToFirestore(userId: string, lesson: Lesson): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const lessonDocRef = doc(db, 'users', activeUid, 'lessons', lesson.id);
    const nowIso = new Date().toISOString();
    const cleanLesson = sanitizeForFirestore({
      ...lesson,
      ownerUserId: activeUid,
      completedAt: lesson.status === 'Completed' ? (lesson.completedAt || nowIso) : '',
      updatedAt: lesson.updatedAt || nowIso,
    });
    await setDoc(lessonDocRef, cleanLesson, { merge: true });

    // Refresh student portal snapshot
    if (lesson.studentId) {
      syncPortalSnapshotForStudent(activeUid, lesson.studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`saveLessonToFirestore note:`, err);
  }
}

export async function deleteLessonFromFirestore(userId: string, lessonId: string, studentId?: string): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    await deleteDoc(doc(db, 'users', activeUid, 'lessons', lessonId));
    if (studentId) {
      syncPortalSnapshotForStudent(activeUid, studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`deleteLessonFromFirestore note:`, err);
  }
}

export async function saveProposalToFirestore(userId: string, proposal: ScheduleProposal): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const proposalDocRef = doc(db, 'users', activeUid, 'proposals', proposal.id);
    await setDoc(proposalDocRef, sanitizeForFirestore({ ...proposal, ownerUserId: activeUid }), { merge: true });

    // Refresh student portal snapshot
    if (proposal.studentId) {
      syncPortalSnapshotForStudent(activeUid, proposal.studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`saveProposalToFirestore note:`, err);
  }
}

export async function deleteProposalFromFirestore(userId: string, proposalId: string, studentId?: string): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    await deleteDoc(doc(db, 'users', activeUid, 'proposals', proposalId));
    if (studentId) {
      syncPortalSnapshotForStudent(activeUid, studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`deleteProposalFromFirestore note:`, err);
  }
}

export async function saveProgressReportToFirestore(userId: string, report: StudentProgressReport): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const reportDocRef = doc(db, 'users', activeUid, 'progressReports', report.id);
    await setDoc(reportDocRef, sanitizeForFirestore({ ...report, ownerUserId: activeUid }), { merge: true });

    // Sync public snapshot to progress_report_index for instant single-document parent viewing
    if (report.shareToken) {
      syncProgressReportSnapshot(activeUid, report).catch((e) => {
        console.warn('Background progress report snapshot sync error:', e);
      });
    } else if (report.studentId) {
      syncPortalSnapshotForStudent(activeUid, report.studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`saveProgressReportToFirestore note:`, err);
  }
}

export async function deleteProgressReportFromFirestore(userId: string, reportId: string, shareToken?: string, studentId?: string): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    await deleteDoc(doc(db, 'users', activeUid, 'progressReports', reportId));
    if (shareToken) {
      try {
        await deleteDoc(doc(db, 'progress_report_index', shareToken));
      } catch (e) {
        console.warn('Failed to delete report index:', e);
      }
    }
    if (studentId) {
      syncPortalSnapshotForStudent(activeUid, studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`deleteProgressReportFromFirestore note:`, err);
  }
}

// ==========================================
// ATOMIC TRANSACTIONS FOR PACKAGE BALANCES
// Guarantees package hours are never corrupted by concurrent edits
// ==========================================

export async function createMultipleLessonsWithPackageDeductionTransaction(
  userId: string,
  lessons: Lesson[],
  deductPackageHours: boolean
): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid || !lessons || lessons.length === 0) return;
  try {
    const studentId = lessons[0].studentId;
    const nowIso = new Date().toISOString();

    if (!deductPackageHours) {
      const batch = writeBatch(db);
      for (const lesson of lessons) {
        const lessonRef = doc(db, 'users', activeUid, 'lessons', lesson.id);
        const cleanLesson = sanitizeForFirestore({
          ...lesson,
          ownerUserId: activeUid,
          completedAt: lesson.status === 'Completed' ? (lesson.completedAt || nowIso) : '',
          updatedAt: lesson.updatedAt || nowIso,
        });
        batch.set(lessonRef, cleanLesson, { merge: true });
      }
      await batch.commit();
      if (studentId) {
        syncPortalSnapshotForStudent(activeUid, studentId).catch(() => {});
      }
      return;
    }

    // Query active packages BEFORE running the transaction
    const packagesRef = collection(db, 'users', activeUid, 'packages');
    const q = query(packagesRef, where('studentId', '==', studentId), where('status', '==', 'Active'));
    const pkgsSnap = await getDocs(q);

    await runTransaction(db, async (txn) => {
      // Load current package snapshots into memory
      const pkgMap = new Map<string, LessonPackage>();
      for (const d of pkgsSnap.docs) {
        const snap = await txn.get(d.ref);
        if (snap.exists()) {
          pkgMap.set(d.id, snap.data() as LessonPackage);
        }
      }

      for (const lesson of lessons) {
        let hoursToDeduct = (lesson.packageDeduction && lesson.status === 'Completed') ? Number(lesson.duration || 1) : 0;
        let assignedPkgId = lesson.packageId;

        if (hoursToDeduct > 0) {
          for (const [pkgId, pkgData] of pkgMap.entries()) {
            if (hoursToDeduct <= 0) break;
            if (pkgData.remainingHours > 0) {
              assignedPkgId = pkgId;
              const deduct = Math.min(pkgData.remainingHours, hoursToDeduct);
              const newRemaining = Math.max(0, pkgData.remainingHours - deduct);
              const newUsed = (pkgData.usedHours || 0) + deduct;
              hoursToDeduct -= deduct;

              const updatedPkg: LessonPackage = {
                ...pkgData,
                remainingHours: newRemaining,
                usedHours: newUsed,
                status: (newRemaining === 0 ? 'Completed' : 'Active') as 'Completed' | 'Active',
              };
              pkgMap.set(pkgId, updatedPkg);
              txn.set(
                doc(db, 'users', activeUid, 'packages', pkgId),
                sanitizeForFirestore(updatedPkg),
                { merge: true }
              );
            }
          }
        }

        const finalLesson = sanitizeForFirestore({
          ...lesson,
          packageId: assignedPkgId || lesson.packageId,
          packageDeduction: lesson.packageDeduction && hoursToDeduct < Number(lesson.duration || 1),
          ownerUserId: activeUid,
          completedAt: lesson.status === 'Completed' ? (lesson.completedAt || nowIso) : '',
          updatedAt: lesson.updatedAt || nowIso,
        });
        const lessonRef = doc(db, 'users', activeUid, 'lessons', lesson.id);
        txn.set(lessonRef, finalLesson, { merge: true });
      }
    });

    if (studentId) {
      syncPortalSnapshotForStudent(activeUid, studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`createMultipleLessonsWithPackageDeductionTransaction note:`, err);
  }
}

export async function createLessonWithPackageDeductionTransaction(
  userId: string,
  lesson: Lesson,
  deductPackageHours: boolean
): Promise<void> {
  return createMultipleLessonsWithPackageDeductionTransaction(userId, [lesson], deductPackageHours);
}

export async function cancelLessonWithPackageRefundTransaction(
  userId: string,
  lessonId: string,
  reason?: string,
  refundPackage: boolean = true
): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const lessonRef = doc(db, 'users', activeUid, 'lessons', lessonId);
    let affectedStudentId: string | undefined;

    // Read lesson first to get student ID
    const lessonSnap = await getDoc(lessonRef);
    if (!lessonSnap.exists()) return;
    const lessonData = lessonSnap.data() as Lesson;
    affectedStudentId = lessonData.studentId;

    let pkgsSnapDocs: any[] = [];
    if (refundPackage && lessonData.packageDeduction && lessonData.studentId) {
      const packagesRef = collection(db, 'users', activeUid, 'packages');
      const q = query(packagesRef, where('studentId', '==', lessonData.studentId));
      const pkgsSnap = await getDocs(q);
      pkgsSnapDocs = pkgsSnap.docs;
    }

    await runTransaction(db, async (txn) => {
      const currentSnap = await txn.get(lessonRef);
      if (!currentSnap.exists()) return;
      const curData = currentSnap.data() as Lesson;

      const updatedLesson: Lesson = {
        ...curData,
        status: 'Cancelled',
        cancellationReason: reason || curData.cancellationReason,
      };

      if (refundPackage && curData.packageDeduction && curData.studentId) {
        let hoursToRestore = curData.duration;
        for (const d of pkgsSnapDocs) {
          const pkgSnap = await txn.get(d.ref);
          if (!pkgSnap.exists()) continue;
          const pkg = pkgSnap.data() as LessonPackage;
          if (hoursToRestore > 0 && pkg.usedHours > 0) {
            const restore = Math.min(pkg.usedHours, hoursToRestore);
            const newUsed = Math.max(0, pkg.usedHours - restore);
            const newRemaining = pkg.remainingHours + restore;
            hoursToRestore -= restore;

            txn.set(d.ref, {
              ...pkg,
              usedHours: newUsed,
              remainingHours: newRemaining,
              status: 'Active',
            });
          }
        }
      }

      txn.set(lessonRef, updatedLesson);
    });

    if (affectedStudentId) {
      syncPortalSnapshotForStudent(activeUid, affectedStudentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`cancelLessonWithPackageRefundTransaction note:`, err);
  }
}

export async function acceptProposalWithLessonAndPackageTransaction(
  userId: string,
  proposalId: string,
  lesson: Lesson,
  deductPackageHours: boolean
): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  try {
    const proposalRef = doc(db, 'users', activeUid, 'proposals', proposalId);
    const lessonRef = doc(db, 'users', activeUid, 'lessons', lesson.id);

    let pkgsSnapDocs: any[] = [];
    if (deductPackageHours && lesson.studentId) {
      const packagesRef = collection(db, 'users', activeUid, 'packages');
      const q = query(packagesRef, where('studentId', '==', lesson.studentId), where('status', '==', 'Active'));
      const pkgsSnap = await getDocs(q);
      pkgsSnapDocs = pkgsSnap.docs;
    }

    await runTransaction(db, async (txn) => {
      const propSnap = await txn.get(proposalRef);
      if (propSnap.exists()) {
        const propData = propSnap.data() as ScheduleProposal;
        txn.set(proposalRef, {
          ...propData,
          status: 'Accepted',
          updatedAt: new Date().toISOString(),
        });
      }

      if (deductPackageHours && lesson.studentId) {
        let hoursToDeduct = lesson.duration;
        for (const d of pkgsSnapDocs) {
          const pkgSnap = await txn.get(d.ref);
          if (!pkgSnap.exists()) continue;
          const pkgData = pkgSnap.data() as LessonPackage;
          if (hoursToDeduct > 0 && pkgData.remainingHours > 0) {
            const deduct = Math.min(pkgData.remainingHours, hoursToDeduct);
            const newRemaining = Math.max(0, pkgData.remainingHours - deduct);
            const newUsed = (pkgData.usedHours || 0) + deduct;
            hoursToDeduct -= deduct;

            txn.set(d.ref, {
              ...pkgData,
              remainingHours: newRemaining,
              usedHours: newUsed,
              status: newRemaining === 0 ? 'Completed' : 'Active',
            });
          }
        }
      }

      txn.set(lessonRef, { ...lesson, ownerUserId: activeUid });
    });

    if (lesson.studentId) {
      syncPortalSnapshotForStudent(activeUid, lesson.studentId).catch(() => {});
    }
  } catch (err) {
    console.warn(`acceptProposalWithLessonAndPackageTransaction note:`, err);
  }
}

export async function toggleLessonCompletionInFirestore(
  userId: string,
  lessonId: string,
  newStatus: 'Completed' | 'Scheduled'
): Promise<Lesson | null> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return null;
  try {
    const lessonRef = doc(db, 'users', activeUid, 'lessons', lessonId);
    const lessonSnap = await getDoc(lessonRef);
    if (!lessonSnap.exists()) return null;
    const lessonData = lessonSnap.data() as Lesson;
    const nowIso = new Date().toISOString();
    const updatedLesson: Lesson = {
      ...lessonData,
      status: newStatus,
      completedAt: newStatus === 'Completed' ? (lessonData.completedAt || nowIso) : '',
      updatedAt: nowIso,
      ownerUserId: activeUid,
    };
    await setDoc(lessonRef, sanitizeForFirestore(updatedLesson), { merge: true });
    if (updatedLesson.studentId) {
      syncPortalSnapshotForStudent(activeUid, updatedLesson.studentId).catch(() => {});
    }
    return updatedLesson;
  } catch (err) {
    console.warn(`toggleLessonCompletionInFirestore note:`, err);
    return null;
  }
}

// ==========================================
// SAFE BATCH IMPORT / RESTORE
// ==========================================

export async function batchImportTutorData(
  userId: string,
  data: {
    students?: Student[];
    packages?: LessonPackage[];
    lessons?: Lesson[];
    proposals?: ScheduleProposal[];
    progressReports?: StudentProgressReport[];
    homework?: HomeworkAssignment[];
    settings?: AppSettings;
  },
  mode: 'merge' | 'replace' = 'replace'
): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  const batch = writeBatch(db);

  if (data.settings) {
    const userDocRef = doc(db, 'users', activeUid);
    batch.set(
      userDocRef,
      sanitizeForFirestore({
        settings: data.settings,
        businessName: data.settings.businessName,
        name: data.settings.tutorName,
      }),
      { merge: true }
    );
  }

  if (data.students) {
    for (const s of data.students) {
      batch.set(
        doc(db, 'users', activeUid, 'students', s.id),
        sanitizeForFirestore({ ...s, ownerUserId: activeUid }),
        { merge: true }
      );
      if (s.portalToken) {
        const studentPackages = (data.packages || []).filter((p) => p.studentId === s.id);
        const studentLessons = (data.lessons || []).filter((l) => l.studentId === s.id);
        const studentProposals = (data.proposals || []).filter((pr) => pr.studentId === s.id);
        const studentReports = (data.progressReports || []).filter((r) => r.studentId === s.id);
        const publicSnapshot = buildSanitizedPortalSnapshot(
          s,
          studentPackages,
          studentLessons,
          studentProposals,
          studentReports,
          data.settings
        );
        batch.set(
          doc(db, 'portal_index', s.portalToken),
          sanitizeForFirestore({
            token: s.portalToken,
            tutorUid: activeUid,
            studentId: s.id,
            publicSnapshot,
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
      }
    }
  }

  if (data.packages) {
    for (const p of data.packages) {
      batch.set(
        doc(db, 'users', activeUid, 'packages', p.id),
        sanitizeForFirestore({ ...p, ownerUserId: activeUid }),
        { merge: true }
      );
    }
  }

  if (data.lessons) {
    const nowIso = new Date().toISOString();
    for (const l of data.lessons) {
      batch.set(
        doc(db, 'users', activeUid, 'lessons', l.id),
        sanitizeForFirestore({
          ...l,
          ownerUserId: activeUid,
          completedAt: l.status === 'Completed' ? (l.completedAt || nowIso) : '',
          updatedAt: l.updatedAt || nowIso,
        }),
        { merge: true }
      );
    }
  }

  if (data.proposals) {
    for (const prop of data.proposals) {
      batch.set(
        doc(db, 'users', activeUid, 'proposals', prop.id),
        sanitizeForFirestore({ ...prop, ownerUserId: activeUid }),
        { merge: true }
      );
    }
  }

  if (data.progressReports) {
    for (const r of data.progressReports) {
      batch.set(
        doc(db, 'users', activeUid, 'progressReports', r.id),
        sanitizeForFirestore({ ...r, ownerUserId: activeUid }),
        { merge: true }
      );
      if (r.shareToken) {
        const studentObj = (data.students || []).find((s) => s.id === r.studentId);
        const referencedWeekly: Array<{ id: string; periodLabel: string; numberOfClasses?: number; shareToken?: string; isShared: boolean }> = [];
        if (r.periodType === 'monthly' && r.selectedWeeklyReportIds?.length) {
          for (const wId of r.selectedWeeklyReportIds) {
            const wObj = (data.progressReports || []).find((rep) => rep.id === wId);
            if (wObj && wObj.sharedWithParent !== false && wObj.shareToken) {
              referencedWeekly.push({
                id: wObj.id,
                periodLabel: wObj.periodLabel,
                numberOfClasses: wObj.numberOfClasses || 2,
                shareToken: wObj.shareToken,
                isShared: true,
              });
            }
          }
        }
        const reportSnapshot = buildSanitizedPublicReportSnapshot(
          r,
          studentObj,
          data.settings,
          referencedWeekly
        );
        batch.set(
          doc(db, 'progress_report_index', r.shareToken),
          sanitizeForFirestore({
            token: r.shareToken,
            tutorUid: activeUid,
            studentId: r.studentId,
            reportId: r.id,
            isShared: r.sharedWithParent !== false,
            publicSnapshot: reportSnapshot,
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
      }
    }
  }

  if (data.homework) {
    for (const hw of data.homework) {
      batch.set(
        doc(db, 'users', activeUid, 'homework', hw.id),
        sanitizeForFirestore({ ...hw, ownerUserId: activeUid }),
        { merge: true }
      );
    }
  }

  await batch.commit();
}

export async function saveHomeworkToFirestore(userId: string, assignment: HomeworkAssignment): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  const docRef = doc(db, 'users', activeUid, 'homework', assignment.id);
  await setDoc(docRef, sanitizeForFirestore({ ...assignment, ownerUserId: activeUid }), { merge: true });
}

export async function deleteHomeworkFromFirestore(userId: string, assignmentId: string): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  if (!activeUid) return;
  const docRef = doc(db, 'users', activeUid, 'homework', assignmentId);
  await deleteDoc(docRef);
}

// ==========================================
// PUBLIC PROGRESS REPORT & STUDENT PORTAL
// ==========================================

export async function revokeProgressReportShareInFirestore(userId: string, report: StudentProgressReport): Promise<void> {
  const activeUid = auth.currentUser?.uid || userId;
  const updatedReport: StudentProgressReport = {
    ...report,
    sharedWithParent: false,
    updatedAt: new Date().toISOString(),
  };

  await saveProgressReportToFirestore(activeUid, updatedReport);

  if (report.shareToken) {
    try {
      const indexDocRef = doc(db, 'progress_report_index', report.shareToken);
      await setDoc(indexDocRef, { isShared: false, updatedAt: new Date().toISOString() }, { merge: true });
    } catch (e) {
      console.warn('Failed to update report index on revoke:', e);
    }
  }
}

export async function regenerateProgressReportShareTokenInFirestore(
  userId: string,
  report: StudentProgressReport,
  newToken: string
): Promise<StudentProgressReport> {
  const activeUid = auth.currentUser?.uid || userId;
  const oldToken = report.shareToken;
  if (oldToken) {
    try {
      await deleteDoc(doc(db, 'progress_report_index', oldToken));
    } catch (e) {
      console.warn('Failed to delete old report index:', e);
    }
  }

  const updatedReport: StudentProgressReport = {
    ...report,
    shareToken: newToken,
    sharedWithParent: true,
    sharedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await saveProgressReportToFirestore(activeUid, updatedReport);
  return updatedReport;
}

export async function loadPublicProgressReportFromFirestore(shareToken: string): Promise<{
  report: StudentProgressReport;
  student: { id?: string; name: string; grade?: string; subject?: string };
  tutorInfo: { name?: string; businessName?: string; email?: string; timezone?: string; currency?: string };
  referencedWeeklyReports?: Array<{ id: string; periodLabel: string; numberOfClasses?: number; shareToken?: string; isShared: boolean }>;
} | null> {
  if (!shareToken) return null;

  const indexDocRef = doc(db, 'progress_report_index', shareToken);
  const indexSnap = await getDoc(indexDocRef);

  if (!indexSnap.exists()) {
    return null;
  }

  const indexData = indexSnap.data() as {
    tutorUid: string;
    studentId: string;
    reportId: string;
    isShared?: boolean;
    publicSnapshot?: any;
  };

  // Immediate 1-read rejection for unshared or malformed records
  if (!indexData || indexData.isShared === false || !indexData.tutorUid || !indexData.reportId) {
    return null;
  }

  // OPTIMIZATION: Instant 1-read response from sanitized publicSnapshot
  if (indexData.publicSnapshot) {
    const snap = indexData.publicSnapshot;
    const report: StudentProgressReport = {
      id: snap.id || indexData.reportId,
      studentId: snap.studentId || indexData.studentId,
      subject: snap.subject || 'Mathematics',
      periodType: snap.periodType || 'weekly',
      periodLabel: snap.periodLabel || '',
      startDate: snap.startDate,
      endDate: snap.endDate,
      monthYear: snap.monthYear,
      numberOfClasses: snap.numberOfClasses,
      selectedWeeklyReportIds: snap.selectedWeeklyReportIds || [],
      assessmentColumns: snap.assessmentColumns || [],
      topics: snap.topics || [],
      futureTopics: snap.futureTopics || [],
      overallAverage: snap.overallAverage,
      parentComment: snap.parentComment || '',
      sharedWithParent: true,
      shareToken: shareToken,
      sharedAt: snap.sharedAt,
      createdAt: snap.createdAt || new Date().toISOString(),
      updatedAt: snap.updatedAt || new Date().toISOString(),
    };

    const student = {
      id: snap.studentId || indexData.studentId,
      name: snap.studentName || 'Student',
      grade: snap.grade || '',
      subject: snap.subject || 'Mathematics',
    };

    const tutorInfo = {
      name: snap.tutorName || 'Tutor',
      businessName: snap.businessName || 'Tutoring Academy',
      email: snap.tutorEmail || '',
      timezone: snap.timezone || 'Asia/Manila',
      currency: snap.currency || '₱',
    };

    const referencedWeeklyReports = snap.referencedWeeklyReports || [];

    return {
      report,
      student,
      tutorInfo,
      referencedWeeklyReports,
    };
  }

  // Fallback: Parallel batch read for legacy links created before snapshot migration
  const { tutorUid, studentId, reportId } = indexData;

  const [reportSnap, studentSnap, tutorSnap] = await Promise.all([
    getDoc(doc(db, 'users', tutorUid, 'progressReports', reportId)),
    studentId ? getDoc(doc(db, 'users', tutorUid, 'students', studentId)).catch(() => null) : Promise.resolve(null),
    getDoc(doc(db, 'users', tutorUid)).catch(() => null),
  ]);

  if (!reportSnap.exists()) {
    return null;
  }

  const rawReport = { ...reportSnap.data(), id: reportSnap.id } as StudentProgressReport;
  if (rawReport.sharedWithParent === false || (rawReport.shareToken && rawReport.shareToken !== shareToken)) {
    return null;
  }

  const { privateTeacherNotes, ...safeReport } = rawReport;

  let studentData = { name: 'Student', grade: '', subject: rawReport.subject, id: studentId };
  if (studentSnap && studentSnap.exists()) {
    const s = studentSnap.data();
    studentData = {
      id: studentSnap.id,
      name: s.name || 'Student',
      grade: s.grade || '',
      subject: s.subject || rawReport.subject,
    };
  }

  const tutorData = tutorSnap && tutorSnap.exists() ? tutorSnap.data() : {};
  const tutorSettings = tutorData.settings || {};

  const tutorInfo = {
    name: tutorSettings.tutorName || tutorData.name || 'Tutor',
    businessName: tutorSettings.businessName || tutorData.businessName || 'Tutoring Academy',
    email: tutorSettings.tutorEmail || tutorData.email || '',
    timezone: tutorSettings.timezone || 'Asia/Manila',
    currency: tutorSettings.currency || '₱',
  };

  const referencedWeeklyReports: Array<{ id: string; periodLabel: string; numberOfClasses?: number; shareToken?: string; isShared: boolean }> = [];
  if (safeReport.periodType === 'monthly' && safeReport.selectedWeeklyReportIds && safeReport.selectedWeeklyReportIds.length > 0) {
    const weekDocs = await Promise.all(
      safeReport.selectedWeeklyReportIds.map((wId) =>
        getDoc(doc(db, 'users', tutorUid, 'progressReports', wId)).catch(() => null)
      )
    );
    for (const weekSnap of weekDocs) {
      if (weekSnap && weekSnap.exists()) {
        const wData = weekSnap.data() as StudentProgressReport;
        if (wData.sharedWithParent !== false && wData.shareToken) {
          referencedWeeklyReports.push({
            id: weekSnap.id,
            periodLabel: wData.periodLabel,
            numberOfClasses: wData.numberOfClasses || 2,
            shareToken: wData.shareToken,
            isShared: true,
          });
        }
      }
    }
  }

  // Asynchronously backfill snapshot into index for subsequent instant loads
  syncProgressReportSnapshot(tutorUid, rawReport, {
    student: studentData as Student,
    settings: tutorSettings,
    referencedWeeklyReports,
  }).catch(() => {});

  return {
    report: safeReport as StudentProgressReport,
    student: studentData,
    tutorInfo,
    referencedWeeklyReports,
  };
}

export async function loadStudentPortalDataFromFirestore(token: string): Promise<{
  student: Student;
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals: ScheduleProposal[];
  progressReports: StudentProgressReport[];
  settings: AppSettings;
} | null> {
  const portalIndexRef = doc(db, 'portal_index', token);
  const portalSnap = await getDoc(portalIndexRef);

  if (!portalSnap.exists()) {
    return null;
  }

  const portalData = portalSnap.data() as {
    tutorUid: string;
    studentId: string;
    publicSnapshot?: {
      student: Student;
      packages: LessonPackage[];
      lessons: Lesson[];
      proposals: ScheduleProposal[];
      progressReports: StudentProgressReport[];
      settings: AppSettings;
    };
  };

  if (!portalData || !portalData.tutorUid || !portalData.studentId) {
    return null;
  }

  // OPTIMIZATION: Instant 1-read response from sanitized publicSnapshot
  if (portalData.publicSnapshot && portalData.publicSnapshot.student) {
    return {
      student: portalData.publicSnapshot.student,
      packages: portalData.publicSnapshot.packages || [],
      lessons: portalData.publicSnapshot.lessons || [],
      proposals: portalData.publicSnapshot.proposals || [],
      progressReports: portalData.publicSnapshot.progressReports || [],
      settings: portalData.publicSnapshot.settings || {
        businessName: 'Math Academy',
        tutorName: 'Tutor',
        tutorEmail: '',
        adminEmail: '',
        timezone: 'Asia/Manila',
        currency: '₱',
        currencyCode: 'PHP',
        autoGenerateMeet: true,
        defaultDuration: 1.0,
        defaultFee: 350,
        defaultHourlyRate: 350,
        calendarId: 'primary',
      },
    };
  }

  // Fallback: Parallel reads for legacy tokens created before snapshot migration
  const { tutorUid, studentId } = portalData;

  const [tutorDocSnap, studentSnap, packagesSnap, lessonsSnap, proposalsSnap, reportsSnap] = await Promise.all([
    getDoc(doc(db, 'users', tutorUid)),
    getDoc(doc(db, 'users', tutorUid, 'students', studentId)),
    getDocs(query(collection(db, 'users', tutorUid, 'packages'), where('studentId', '==', studentId))),
    getDocs(query(collection(db, 'users', tutorUid, 'lessons'), where('studentId', '==', studentId))),
    getDocs(query(collection(db, 'users', tutorUid, 'proposals'), where('studentId', '==', studentId))),
    getDocs(query(collection(db, 'users', tutorUid, 'progressReports'), where('studentId', '==', studentId))),
  ]);

  if (!studentSnap.exists()) {
    return null;
  }

  const student = { ...studentSnap.data(), id: studentSnap.id } as Student;
  const tutorData = tutorDocSnap.data() || {};
  const settings: AppSettings = tutorData.settings || {
    businessName: tutorData.businessName || 'Math Academy',
    tutorName: tutorData.name || 'Tutor',
    tutorEmail: tutorData.email || '',
    adminEmail: tutorData.email || '',
    timezone: 'Asia/Manila',
    currency: '₱',
    currencyCode: 'PHP',
    autoGenerateMeet: true,
    defaultDuration: 1.0,
    defaultFee: 350,
    defaultHourlyRate: 350,
    calendarId: 'primary',
  };

  const packages = packagesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as LessonPackage));
  const lessons = lessonsSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Lesson));
  const proposals = proposalsSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ScheduleProposal));
  const progressReports = reportsSnap.docs
    .map((d) => ({ ...d.data(), id: d.id } as StudentProgressReport))
    .filter((r) => r.sharedWithParent !== false)
    .map((r) => {
      const { privateTeacherNotes, ...safeReport } = r;
      return safeReport as StudentProgressReport;
    });

  // Asynchronously backfill snapshot for subsequent instant loads
  syncPortalSnapshotForStudent(tutorUid, studentId, {
    student,
    packages,
    lessons,
    proposals,
    progressReports,
    settings,
  }).catch(() => {});

  return {
    student,
    packages,
    lessons,
    proposals,
    progressReports,
    settings,
  };
}

export async function submitProposalFromPortalToFirestore(
  token: string,
  proposal: ScheduleProposal
): Promise<ScheduleProposal> {
  const portalIndexRef = doc(db, 'portal_index', token);
  const portalSnap = await getDoc(portalIndexRef);

  if (!portalSnap.exists()) {
    throw new Error('Invalid or expired student portal link.');
  }

  const { tutorUid, studentId } = portalSnap.data() as { tutorUid: string; studentId: string };
  const proposalRef = doc(db, 'users', tutorUid, 'proposals', proposal.id);
  await setDoc(proposalRef, { ...proposal, ownerUserId: tutorUid });

  // Refresh portal snapshot
  syncPortalSnapshotForStudent(tutorUid, studentId || proposal.studentId).catch(() => {});

  return proposal;
}

export async function requestCancelLessonFromPortalInFirestore(
  token: string,
  lessonId: string,
  reason: string
): Promise<void> {
  const portalIndexRef = doc(db, 'portal_index', token);
  const portalSnap = await getDoc(portalIndexRef);

  if (!portalSnap.exists()) {
    throw new Error('Invalid or expired student portal link.');
  }

  const { tutorUid, studentId } = portalSnap.data() as { tutorUid: string; studentId: string };
  const lessonRef = doc(db, 'users', tutorUid, 'lessons', lessonId);
  await setDoc(
    lessonRef,
    {
      status: 'Cancellation Requested',
      cancellationReason: reason,
      cancellationRequestedBy: 'student',
      cancellationRequestedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  // Refresh portal snapshot
  if (studentId) {
    syncPortalSnapshotForStudent(tutorUid, studentId).catch(() => {});
  }
}

// Deprecated legacy alias kept to satisfy any external references safely
export async function syncAllTutorDataToFirestore(
  userId: string,
  payload: {
    students?: Student[];
    packages?: LessonPackage[];
    lessons?: Lesson[];
    proposals?: ScheduleProposal[];
    progressReports?: StudentProgressReport[];
    settings?: AppSettings;
  }
): Promise<void> {
  await batchImportTutorData(userId, payload, 'merge');
}
