import React, { useState, useEffect, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { StudentsView } from './components/StudentsView';
import { CalendarView } from './components/CalendarView';
import { LessonsListView } from './components/LessonsListView';
import { StudentPortal } from './components/StudentPortal';
import { DeploymentGuideView } from './components/DeploymentGuideView';
import { SettingsView } from './components/SettingsView';
import { ScheduleLessonModal } from './components/ScheduleLessonModal';
import { StudentModal } from './components/StudentModal';
import { PackageModal } from './components/PackageModal';
import { AuthView } from './components/AuthView';
import { ParentProgressReportView } from './components/ParentProgressReportView';
import { HomeworkView } from './components/HomeworkView';

import { 
  Student, 
  LessonPackage, 
  Lesson, 
  AppSettings, 
  PaymentStatus,
  ActiveTab,
  User,
  ScheduleProposal,
  StudentProgressReport,
  PublicProgressReportData,
  HomeworkAssignment
} from './types';
import { api, setStoredUser, mergeEntityLists } from './utils/api';
import { 
  auth, 
  subscribeToUserData, 
  saveStudentToFirestore, 
  deleteStudentFromFirestore, 
  savePackageToFirestore, 
  deletePackageFromFirestore, 
  saveLessonToFirestore, 
  deleteLessonFromFirestore, 
  saveProposalToFirestore, 
  deleteProposalFromFirestore, 
  saveProgressReportToFirestore, 
  deleteProgressReportFromFirestore, 
  saveHomeworkToFirestore,
  deleteHomeworkFromFirestore,
  saveUserSettingsToFirestore, 
  createLessonWithPackageDeductionTransaction, 
  createMultipleLessonsWithPackageDeductionTransaction,
  cancelLessonWithPackageRefundTransaction, 
  acceptProposalWithLessonAndPackageTransaction, 
  batchImportTutorData 
} from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  generatePortalToken, 
  getTutorLocalCache, 
  setTutorLocalCache, 
  clearTutorLocalCache,
  syncPackageBalances
} from './utils/storage';
import { generateGoogleMeetUrl } from './utils/calendar';
import { utcToZoned } from './utils/timezone';
import { Loader2, AlertCircle, ArrowLeft, ShieldCheck } from 'lucide-react';

const DEFAULT_SETTINGS: AppSettings = {
  adminEmail: '',
  tutorName: 'Tutor',
  tutorEmail: '',
  businessName: 'Math Tutoring Academy',
  currency: '₱',
  currencyCode: 'PHP',
  defaultHourlyRate: 350,
  defaultFee: 350,
  timezone: 'Asia/Manila',
  calendarId: 'primary',
};

export default function App() {
  // Authentication State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');

  // Navigation tab state
  const [currentTab, setCurrentTab] = useState<ActiveTab>('dashboard');

  // Application Data State (Strictly single-source-of-truth from Firestore)
  const [students, setStudents] = useState<Student[]>([]);
  const [packages, setPackages] = useState<LessonPackage[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [proposals, setProposals] = useState<ScheduleProposal[]>([]);
  const [progressReports, setProgressReports] = useState<StudentProgressReport[]>([]);
  const [homeworkList, setHomeworkList] = useState<HomeworkAssignment[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // Modals
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [schedulePreSelectedStudentId, setSchedulePreSelectedStudentId] = useState<string | undefined>();
  const [schedulePreSelectedDate, setSchedulePreSelectedDate] = useState<string | undefined>();

  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [studentToEdit, setStudentToEdit] = useState<Student | null>(null);

  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [packagePreSelectedStudentId, setPackagePreSelectedStudentId] = useState<string | undefined>();

  // Student portal selected student
  const [activePortalStudentId, setActivePortalStudentId] = useState<string>('');

  // Public Student Portal View (No auth required for student with private token)
  const [publicPortalToken, setPublicPortalToken] = useState<string | null>(null);
  const [publicPortalData, setPublicPortalData] = useState<any | null>(null);
  const [publicPortalLoading, setPublicPortalLoading] = useState<boolean>(false);
  const [publicPortalError, setPublicPortalError] = useState<string | null>(null);

  // Public Parent Progress Report View (No login required for parents with secure link)
  const [publicReportToken, setPublicReportToken] = useState<string | null>(null);
  const [publicReportData, setPublicReportData] = useState<PublicProgressReportData | null>(null);
  const [publicReportLoading, setPublicReportLoading] = useState<boolean>(false);
  const [publicReportError, setPublicReportError] = useState<string | null>(null);

  // Keep ref of active student id to initialize if none selected
  const activePortalStudentIdRef = useRef(activePortalStudentId);
  activePortalStudentIdRef.current = activePortalStudentId;

  // 1. Initial Routing & Public Token Check (Student Portal & Parent Progress Report)
  useEffect(() => {
    async function checkPublicRoutes() {
      const path = window.location.pathname;
      const hash = window.location.hash;
      const searchParams = new URLSearchParams(window.location.search);

      const cleanToken = (val: string) => {
        return decodeURIComponent(val).replace(/^\/+|\/+$/g, '').split('/')[0].split('?')[0].split('#')[0].trim();
      };

      // Check parent progress report token
      let reportTokenFound: string | null = null;
      if (path.startsWith('/progress/')) {
        reportTokenFound = cleanToken(path.slice('/progress/'.length));
      } else if (path.startsWith('/parent/progress/')) {
        reportTokenFound = cleanToken(path.slice('/parent/progress/'.length));
      } else if (hash.startsWith('#/progress/')) {
        reportTokenFound = cleanToken(hash.slice('#/progress/'.length));
      } else if (hash.startsWith('#/parent/progress/')) {
        reportTokenFound = cleanToken(hash.slice('#/parent/progress/'.length));
      } else if (searchParams.get('reportToken')) {
        reportTokenFound = cleanToken(searchParams.get('reportToken')!);
      } else if (searchParams.get('progress')) {
        reportTokenFound = cleanToken(searchParams.get('progress')!);
      } else if (searchParams.get('report')) {
        reportTokenFound = cleanToken(searchParams.get('report')!);
      }

      if (reportTokenFound) {
        setPublicReportToken(reportTokenFound);
        try {
          setPublicReportLoading(true);
          const res = await api.fetchPublicProgressReport(reportTokenFound);
          if (res && res.report) {
            setPublicReportData(res);
          } else {
            setPublicReportError('Progress report not found or is currently not shared.');
          }
        } catch (err: any) {
          setPublicReportError(err.message || 'This progress report link is invalid, expired, or was revoked.');
        } finally {
          setPublicReportLoading(false);
          setAuthChecking(false);
        }
        return true;
      }

      // Check student portal token
      const queryToken = searchParams.get('student') || searchParams.get('token') || searchParams.get('portal') || searchParams.get('studentId');
      let portalTokenFound: string | null = null;
      if (path.startsWith('/student/')) {
        portalTokenFound = cleanToken(path.slice('/student/'.length));
      } else if (path.startsWith('/portal/')) {
        portalTokenFound = cleanToken(path.slice('/portal/'.length));
      } else if (hash.startsWith('#/student/')) {
        portalTokenFound = cleanToken(hash.slice('#/student/'.length));
      } else if (hash.startsWith('#/portal/')) {
        portalTokenFound = cleanToken(hash.slice('#/portal/'.length));
      } else if (queryToken) {
        portalTokenFound = cleanToken(queryToken);
      }

      if (portalTokenFound) {
        setPublicPortalToken(portalTokenFound);
        try {
          setPublicPortalLoading(true);
          const portalRes = await api.fetchStudentPortal(portalTokenFound);
          if (portalRes && portalRes.student) {
            setPublicPortalData(portalRes);
          } else {
            setPublicPortalError('Student portal not found or link has expired.');
          }
        } catch (err: any) {
          setPublicPortalError(err.message || 'Invalid or expired student link.');
        } finally {
          setPublicPortalLoading(false);
          setAuthChecking(false);
        }
        return true;
      }

      return false;
    }

    checkPublicRoutes();
  }, []);

  // 2. Real-Time Firebase Auth & Session Subscription
  useEffect(() => {
    let unsubUserData: (() => void) | null = null;

    const setupUserSubscriptions = (userId: string) => {
      if (unsubUserData) {
        unsubUserData();
      }

      // Attach live Firestore listeners for real-time multi-tab & multi-device sync
      unsubUserData = subscribeToUserData(userId, {
        onSettingsChange: (newSettings, profile) => {
          setSettings(newSettings);
          setCurrentUser((prev) => 
            prev ? { ...prev, name: profile.name || prev.name, businessName: profile.businessName || prev.businessName } : prev
          );
          setTutorLocalCache(userId, { settings: newSettings });
          setCloudSyncStatus('synced');
        },
        onStudentsChange: (newStudents) => {
          setStudents(newStudents);
          setTutorLocalCache(userId, { students: newStudents });
          setCloudSyncStatus('synced');
          if (newStudents.length > 0 && !activePortalStudentIdRef.current) {
            setActivePortalStudentId(newStudents[0].id);
          }
        },
        onPackagesChange: (newPackages) => {
          setPackages(newPackages);
          setTutorLocalCache(userId, { packages: newPackages });
          setCloudSyncStatus('synced');
        },
        onLessonsChange: (newLessons) => {
          setLessons((prev) => {
            const merged = mergeEntityLists(prev, newLessons);
            setTutorLocalCache(userId, { lessons: merged });
            return merged;
          });
          setCloudSyncStatus('synced');
        },
        onProposalsChange: (newProposals) => {
          setProposals(newProposals);
          setTutorLocalCache(userId, { proposals: newProposals });
          setCloudSyncStatus('synced');
        },
        onProgressReportsChange: (newReports) => {
          setProgressReports(newReports);
          setTutorLocalCache(userId, { progressReports: newReports });
          setCloudSyncStatus('synced');
        },
        onHomeworkChange: (newHomework) => {
          setHomeworkList(newHomework);
          setTutorLocalCache(userId, { homework: newHomework });
          setCloudSyncStatus('synced');
        },
        onError: (err) => {
          console.warn('Real-time sync listener notice:', err);
          setCloudSyncStatus('error');
        }
      });
    };

    const unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const uid = fbUser.uid;
        const displayName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Tutor';
        const email = fbUser.email || '';
        
        const userObj: User = {
          userId: uid,
          name: displayName,
          email: email,
          businessName: `${displayName}'s Math Tutoring`,
          createdAt: new Date().toISOString(),
        };

        setCurrentUser(userObj);
        setStoredUser(userObj);

        // Immediate 0ms hydration from per-user local cache while Firestore snapshot is connecting
        const cached = getTutorLocalCache(uid);
        if (cached) {
          if (cached.students) setStudents(cached.students);
          if (cached.packages) setPackages(cached.packages);
          if (cached.lessons) setLessons(cached.lessons);
          if (cached.proposals) setProposals(cached.proposals);
          if (cached.progressReports) setProgressReports(cached.progressReports);
          if (cached.homework) setHomeworkList(cached.homework);
          if (cached.settings) setSettings(cached.settings);
          if (cached.students && cached.students.length > 0 && !activePortalStudentIdRef.current) {
            setActivePortalStudentId(cached.students[0].id);
          }
        }

        setCloudSyncStatus('syncing');
        setupUserSubscriptions(uid);
        setAuthChecking(false);
      } else {
        // If Firebase Auth is not active, check if user is logged in via server session / local storage
        try {
          const meRes = await api.getMe();
          if (meRes && meRes.user) {
            const userObj = meRes.user;
            setCurrentUser(userObj);
            setStoredUser(userObj);

            const cached = getTutorLocalCache(userObj.userId);
            if (cached) {
              if (cached.students) setStudents(cached.students);
              if (cached.packages) setPackages(cached.packages);
              if (cached.lessons) setLessons(cached.lessons);
              if (cached.proposals) setProposals(cached.proposals);
              if (cached.progressReports) setProgressReports(cached.progressReports);
              if (cached.homework) setHomeworkList(cached.homework);
              if (cached.settings) setSettings(cached.settings);
              if (cached.students && cached.students.length > 0 && !activePortalStudentIdRef.current) {
                setActivePortalStudentId(cached.students[0].id);
              }
            }

            // Sync latest cloud data
            try {
              const cloud = await api.fetchCloudData();
              if (cloud) {
                if (cloud.students) setStudents(cloud.students);
                if (cloud.packages) setPackages(cloud.packages);
                if (cloud.lessons) setLessons(cloud.lessons);
                if (cloud.proposals) setProposals(cloud.proposals);
                if (cloud.progressReports) setProgressReports(cloud.progressReports);
                if (cloud.homework) setHomeworkList(cloud.homework);
                if (cloud.settings) setSettings(cloud.settings);
              }
            } catch (e) {
              console.warn('Initial session fetch note:', e);
            }

            setupUserSubscriptions(userObj.userId);
            setAuthChecking(false);
            return;
          }
        } catch {
          // No active session
        }

        // Clean up when genuinely logged out
        if (unsubUserData) {
          unsubUserData();
          unsubUserData = null;
        }
        setCurrentUser(null);
        setStoredUser(null);
        setStudents([]);
        setPackages([]);
        setLessons([]);
        setProposals([]);
        setProgressReports([]);
        setHomeworkList([]);
        setSettings(DEFAULT_SETTINGS);
        setAuthChecking(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubUserData) {
        unsubUserData();
      }
    };
  }, []);

  // 3. Handle Auth Success (Login or Register)
  const handleAuthSuccess = async (user: User) => {
    setCurrentUser(user);
    setStoredUser(user);
    setAuthChecking(false);
    setCurrentTab('dashboard');

    // Immediate hydration from local cache
    const cached = getTutorLocalCache(user.userId);
    if (cached) {
      if (cached.students) setStudents(cached.students);
      if (cached.packages) setPackages(cached.packages);
      if (cached.lessons) setLessons(cached.lessons);
      if (cached.proposals) setProposals(cached.proposals);
      if (cached.progressReports) setProgressReports(cached.progressReports);
      if (cached.settings) setSettings(cached.settings);
      if (cached.students && cached.students.length > 0 && !activePortalStudentIdRef.current) {
        setActivePortalStudentId(cached.students[0].id);
      }
    }

    // Load initial cloud data in background
    try {
      const cloud = await api.fetchCloudData();
      if (cloud) {
        if (cloud.students) setStudents(cloud.students);
        if (cloud.packages) setPackages(cloud.packages);
        if (cloud.lessons) setLessons(cloud.lessons);
        if (cloud.proposals) setProposals(cloud.proposals);
        if (cloud.progressReports) setProgressReports(cloud.progressReports);
        if (cloud.settings) setSettings(cloud.settings);
      }
    } catch (e) {
      console.warn('Auth success sync notice:', e);
    }
  };

  // 4. Handle Logout
  const handleLogout = async () => {
    console.log('[App.tsx] handleLogout triggered');
    try {
      await api.logout();
      console.log('[App.tsx] handleLogout successfully signed out from api/auth');
    } catch (err) {
      console.error('[App.tsx] handleLogout error during API signout:', err);
    } finally {
      console.log('[App.tsx] handleLogout resetting local state to default');
      setCurrentUser(null);
      setStoredUser(null);
      setStudents([]);
      setPackages([]);
      setLessons([]);
      setProposals([]);
      setProgressReports([]);
      setSettings(DEFAULT_SETTINGS);
      setCurrentTab('dashboard');
    }
  };

  // =================================================================
  // ATOMIC ACTION HANDLERS
  // Every mutation writes ONLY the specific document to Firestore
  // Real-time onSnapshot listeners instantly propagate to all tabs & devices
  // =================================================================

  // 5. Handlers for Students
  const handleSaveStudent = async (savedStudent: Student) => {
    console.log('[App.tsx] handleSaveStudent triggered for student:', {
      id: savedStudent.id,
      name: savedStudent.name,
      grade: savedStudent.grade,
      country: savedStudent.country,
      timeZone: savedStudent.timeZone,
    });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSaveStudent aborted: no authenticated currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      // Optimistic React state update
      setStudents((prev) => {
        const idx = prev.findIndex((s) => s.id === savedStudent.id);
        const next = idx >= 0 ? prev.map((s) => s.id === savedStudent.id ? savedStudent : s) : [savedStudent, ...prev];
        setTutorLocalCache(currentUser.userId, { students: next });
        return next;
      });

      if (!activePortalStudentId) {
        setActivePortalStudentId(savedStudent.id);
      }

      console.log('[App.tsx] handleSaveStudent saving to Firestore...');
      await saveStudentToFirestore(currentUser.userId, savedStudent);
      console.log('[App.tsx] handleSaveStudent saved successfully to Firestore');

      api.syncCloudData({ students: [savedStudent] }).catch((err) => {
        console.warn('[App.tsx] handleSaveStudent fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSaveStudent failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleArchiveStudent = async (studentId: string, archive: boolean) => {
    console.log('[App.tsx] handleArchiveStudent triggered:', { studentId, archive });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleArchiveStudent aborted: no currentUser.userId');
      return;
    }
    const target = students.find((s) => s.id === studentId);
    if (!target) {
      console.warn('[App.tsx] handleArchiveStudent aborted: student target not found in state');
      return;
    }
    try {
      setCloudSyncStatus('syncing');
      const updated: Student = { 
        ...target, 
        status: (archive ? 'Archived' : 'Active') as Student['status'] 
      };

      setStudents((prev) => {
        const next = prev.map((s) => s.id === studentId ? updated : s);
        setTutorLocalCache(currentUser.userId, { students: next });
        return next;
      });

      console.log('[App.tsx] handleArchiveStudent saving status update to Firestore...');
      await saveStudentToFirestore(currentUser.userId, updated);
      console.log('[App.tsx] handleArchiveStudent saved successfully');
      api.syncCloudData({ students: [updated] }).catch((err) => {
        console.warn('[App.tsx] handleArchiveStudent fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleArchiveStudent failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleRegenerateToken = async (studentId: string) => {
    console.log('[App.tsx] handleRegenerateToken triggered for studentId:', studentId);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleRegenerateToken aborted: no currentUser.userId');
      return;
    }
    const target = students.find((s) => s.id === studentId);
    if (!target) {
      console.warn('[App.tsx] handleRegenerateToken aborted: student target not found');
      return;
    }
    if (window.confirm('Regenerate portal token? The previous private link will stop working.')) {
      try {
        setCloudSyncStatus('syncing');
        const newToken = generatePortalToken();
        const updated: Student = { ...target, portalToken: newToken };
        console.log('[App.tsx] handleRegenerateToken new token generated:', newToken);

        setStudents((prev) => {
          const next = prev.map((s) => s.id === studentId ? updated : s);
          setTutorLocalCache(currentUser.userId, { students: next });
          return next;
        });

        await saveStudentToFirestore(currentUser.userId, updated);
        console.log('[App.tsx] handleRegenerateToken saved to Firestore successfully');
        api.syncCloudData({ students: [updated] }).catch((err) => {
          console.warn('[App.tsx] handleRegenerateToken fallback sync warning:', err);
        });
        setCloudSyncStatus('synced');
      } catch (err) {
        console.error('[App.tsx] handleRegenerateToken failed with error:', err);
        setCloudSyncStatus('error');
      }
    }
  };

  // 6. Handlers for Packages
  const handleSavePackage = async (newPkg: LessonPackage) => {
    console.log('[App.tsx] handleSavePackage triggered for package:', {
      id: newPkg.id,
      studentId: newPkg.studentId,
      packageName: newPkg.packageName,
      totalHours: newPkg.totalHours,
      price: newPkg.price,
    });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSavePackage aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      setPackages((prev) => {
        const idx = prev.findIndex((p) => p.id === newPkg.id);
        const next = idx >= 0 ? prev.map((p) => p.id === newPkg.id ? newPkg : p) : [newPkg, ...prev];
        setTutorLocalCache(currentUser.userId, { packages: next });
        return next;
      });

      console.log('[App.tsx] handleSavePackage saving package to Firestore...');
      await savePackageToFirestore(currentUser.userId, newPkg);
      console.log('[App.tsx] handleSavePackage package saved to Firestore successfully');
      api.syncCloudData({ packages: [newPkg] }).catch((err) => {
        console.warn('[App.tsx] handleSavePackage fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSavePackage failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  // 7. Handlers for Lessons
  const handleSaveLessons = async (newLessons: Lesson | Lesson[], deductPackageHours: boolean) => {
    const lessonList = Array.isArray(newLessons) ? newLessons : [newLessons];
    if (lessonList.length === 0) return;
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSaveLessons aborted: no currentUser.userId');
      return;
    }
    console.log('[App.tsx] handleSaveLessons triggered:', {
      count: lessonList.length,
      firstId: lessonList[0].id,
      deductPackageHours,
    });
    try {
      setCloudSyncStatus('syncing');

      let mergedLessons: Lesson[] = [];
      setLessons((prev) => {
        mergedLessons = mergeEntityLists(prev, lessonList);
        setTutorLocalCache(currentUser.userId, { lessons: mergedLessons });
        return mergedLessons;
      });

      // Ensure package balances reflect bought packages minus lessons done
      const studentId = lessonList[0]?.studentId;
      if (studentId) {
        setPackages((prev) => {
          const next = syncPackageBalances(studentId, prev, mergedLessons);
          setTutorLocalCache(currentUser.userId, { packages: next });
          return next;
        });
      }

      console.log('[App.tsx] handleSaveLessons executing Firestore transaction...');
      await createMultipleLessonsWithPackageDeductionTransaction(currentUser.userId, lessonList, deductPackageHours);
      console.log('[App.tsx] handleSaveLessons transaction succeeded in Firestore');
      api.syncCloudData({ lessons: lessonList }).catch((err) => {
        console.warn('[App.tsx] handleSaveLessons fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSaveLessons failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleSaveLesson = async (newLesson: Lesson, deductPackageHours: boolean) => {
    return handleSaveLessons([newLesson], deductPackageHours);
  };

  const handleUpdateLesson = async (updatedLesson: Lesson) => {
    console.log('[App.tsx] handleUpdateLesson triggered for lesson:', {
      id: updatedLesson.id,
      title: updatedLesson.title,
      date: updatedLesson.date,
      startTime: updatedLesson.startTime,
      duration: updatedLesson.duration,
    });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleUpdateLesson aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      const nowIso = new Date().toISOString();
      const cleanUpdated: Lesson = {
        ...updatedLesson,
        ownerUserId: currentUser.userId,
        updatedAt: updatedLesson.updatedAt || nowIso,
        completedAt: updatedLesson.status === 'Completed'
          ? (updatedLesson.completedAt || nowIso)
          : '',
      };

      const nextLessons = lessons.map((l) => l.id === cleanUpdated.id ? cleanUpdated : l);
      setLessons(nextLessons);

      const nextPackages = syncPackageBalances(cleanUpdated.studentId, packages, nextLessons);
      setPackages(nextPackages);
      setTutorLocalCache(currentUser.userId, { lessons: nextLessons, packages: nextPackages });

      // Clear portal cache so portal views update immediately
      api.clearPortalCache();

      // Fast concurrent sync to Express backend and Firestore
      const syncPromise = api.syncCloudData({ lessons: nextLessons, packages: nextPackages });
      const fbPromise = saveLessonToFirestore(currentUser.userId, cleanUpdated);
      const studentPkgs = nextPackages.filter((p) => p && p.studentId === cleanUpdated.studentId);
      const pkgPromises = studentPkgs.map((p) => savePackageToFirestore(currentUser.userId, p));

      await Promise.allSettled([syncPromise, fbPromise, ...pkgPromises]);
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleUpdateLesson failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleCancelLesson = async (lessonId: string, reason?: string, refundPackage: boolean = true) => {
    console.log('[App.tsx] handleCancelLesson triggered:', { lessonId, reason, refundPackage });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleCancelLesson aborted: no currentUser.userId');
      return;
    }
    const target = lessons.find((l) => l.id === lessonId);
    if (!target) {
      console.warn('[App.tsx] handleCancelLesson aborted: lesson not found in state');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const cancelledLesson: Lesson = {
        ...target,
        status: 'Cancelled',
        cancellationReason: reason,
        paymentStatus: 'REFUNDED',
      };

      setLessons((prev) => {
        const next = prev.map((l) => l.id === lessonId ? cancelledLesson : l);
        setTutorLocalCache(currentUser.userId, { lessons: next });
        return next;
      });

      if (refundPackage && target.packageDeduction && target.packageId) {
        console.log('[App.tsx] handleCancelLesson refunding package hours to packageId:', target.packageId);
        setPackages((prev) => {
          const next = prev.map((pkg) => {
            if (pkg.id === target.packageId) {
              const rem = (pkg.remainingHours || 0) + (target.duration || 1);
              return {
                ...pkg,
                remainingHours: rem,
                status: 'Active' as const,
              };
            }
            return pkg;
          });
          setTutorLocalCache(currentUser.userId, { packages: next });
          return next;
        });
      }

      console.log('[App.tsx] handleCancelLesson executing cancel transaction in Firestore...');
      await cancelLessonWithPackageRefundTransaction(currentUser.userId, lessonId, reason, refundPackage);
      console.log('[App.tsx] handleCancelLesson transaction succeeded in Firestore');
      api.syncCloudData({ lessons: [cancelledLesson] }).catch((err) => {
        console.warn('[App.tsx] handleCancelLesson fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleCancelLesson failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  // 8. Handlers for Schedule Proposals & Cancellations
  const handleAcceptProposal = async (proposalId: string) => {
    console.log('[App.tsx] handleAcceptProposal triggered for proposalId:', proposalId);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleAcceptProposal aborted: no currentUser.userId');
      return;
    }
    const proposal = proposals.find((p) => p.id === proposalId);
    if (!proposal) {
      console.warn('[App.tsx] handleAcceptProposal aborted: proposal not found in state');
      return;
    }

    const tutorTimeZone = settings.timezone || 'Asia/Manila';
    const tutorZoned = proposal.startUtc
      ? utcToZoned(proposal.startUtc, tutorTimeZone)
      : null;
    const lessonDate = tutorZoned ? tutorZoned.dateStr : proposal.proposedDate;
    const lessonTime = tutorZoned ? tutorZoned.time24 : proposal.proposedTime;

    const studentPkgs = packages.filter(
      (p) => p.studentId === proposal.studentId && p.status === 'Active' && p.remainingHours >= proposal.duration
    );
    const hasPackage = studentPkgs.length > 0;
    const fee = (settings.defaultHourlyRate || 350) * proposal.duration;

    const newLesson: Lesson = {
      id: `lesson_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      studentId: proposal.studentId,
      calendarEventId: '',
      title: proposal.message ? `Math Lesson - ${proposal.message.substring(0, 30)}` : 'Math Tutoring Session',
      date: lessonDate,
      startTime: lessonTime,
      duration: proposal.duration,
      fee: fee,
      paymentStatus: hasPackage ? 'PAID' : 'PENDING',
      status: 'Scheduled',
      packageDeduction: hasPackage,
      packageId: hasPackage && studentPkgs[0] ? studentPkgs[0].id : undefined,
      googleMeetUrl: generateGoogleMeetUrl(),
      notes: proposal.message,
      startUtc: proposal.startUtc,
      endUtc: proposal.endUtc,
      studentTimeZone: proposal.studentTimeZone,
      tutorTimeZone: tutorTimeZone,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      proposalId: proposal.id,
    };

    console.log('[App.tsx] handleAcceptProposal creating lesson from proposal:', {
      lessonId: newLesson.id,
      lessonDate,
      lessonTime,
      hasPackage,
    });

    try {
      setCloudSyncStatus('syncing');

      setProposals((prev) => {
        const next = prev.map((p) => p.id === proposalId ? { ...p, status: 'Accepted' as const } : p);
        setTutorLocalCache(currentUser.userId, { proposals: next });
        return next;
      });

      setLessons((prev) => {
        const next = [newLesson, ...prev];
        setTutorLocalCache(currentUser.userId, { lessons: next });
        return next;
      });

      if (hasPackage && studentPkgs[0]) {
        setPackages((prev) => {
          const next = prev.map((pkg) => {
            if (pkg.id === studentPkgs[0].id) {
              const rem = Math.max(0, pkg.remainingHours - proposal.duration);
              return {
                ...pkg,
                remainingHours: rem,
                status: rem <= 0 ? 'Completed' as const : pkg.status,
              };
            }
            return pkg;
          });
          setTutorLocalCache(currentUser.userId, { packages: next });
          return next;
        });
      }

      console.log('[App.tsx] handleAcceptProposal executing accept transaction in Firestore...');
      await acceptProposalWithLessonAndPackageTransaction(currentUser.userId, proposalId, newLesson, hasPackage);
      console.log('[App.tsx] handleAcceptProposal transaction completed successfully');
      api.syncCloudData({ lessons: [newLesson] }).catch((err) => {
        console.warn('[App.tsx] handleAcceptProposal fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleAcceptProposal failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleRejectProposal = async (proposalId: string, reason?: string) => {
    console.log('[App.tsx] handleRejectProposal triggered:', { proposalId, reason });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleRejectProposal aborted: no currentUser.userId');
      return;
    }
    const proposal = proposals.find((p) => p.id === proposalId);
    if (!proposal) {
      console.warn('[App.tsx] handleRejectProposal aborted: proposal not found');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const updated: ScheduleProposal = {
        ...proposal,
        status: 'Rejected',
        rejectionReason: reason,
        updatedAt: new Date().toISOString(),
      };

      setProposals((prev) => {
        const next = prev.map((p) => p.id === proposalId ? updated : p);
        setTutorLocalCache(currentUser.userId, { proposals: next });
        return next;
      });

      console.log('[App.tsx] handleRejectProposal saving rejected state to Firestore...');
      await saveProposalToFirestore(currentUser.userId, updated);
      console.log('[App.tsx] handleRejectProposal saved successfully');
      api.syncCloudData({ proposals: [updated] }).catch((err) => {
        console.warn('[App.tsx] handleRejectProposal fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleRejectProposal failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleSubmitProposal = async (proposalData: {
    studentId: string;
    proposedDate: string;
    proposedTime: string;
    duration: number;
    studentTimeZone: string;
    tutorTimeZone: string;
    startUtc: string;
    endUtc: string;
    message?: string;
  }) => {
    console.log('[App.tsx] handleSubmitProposal triggered:', proposalData);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSubmitProposal aborted: no currentUser.userId');
      return;
    }
    const newProposal: ScheduleProposal = {
      id: `prop_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      studentId: proposalData.studentId,
      proposedDate: proposalData.proposedDate,
      proposedTime: proposalData.proposedTime,
      duration: proposalData.duration,
      studentTimeZone: proposalData.studentTimeZone,
      tutorTimeZone: proposalData.tutorTimeZone,
      startUtc: proposalData.startUtc,
      endUtc: proposalData.endUtc,
      message: proposalData.message,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      setCloudSyncStatus('syncing');

      setProposals((prev) => {
        const next = [newProposal, ...prev];
        setTutorLocalCache(currentUser.userId, { proposals: next });
        return next;
      });

      console.log('[App.tsx] handleSubmitProposal saving to Firestore...');
      await saveProposalToFirestore(currentUser.userId, newProposal);
      console.log('[App.tsx] handleSubmitProposal saved to Firestore successfully');
      api.syncCloudData({ proposals: [newProposal] }).catch((err) => {
        console.warn('[App.tsx] handleSubmitProposal fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSubmitProposal failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleRequestCancellation = async (lessonId: string, reason?: string) => {
    console.log('[App.tsx] handleRequestCancellation triggered:', { lessonId, reason });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleRequestCancellation aborted: no currentUser.userId');
      return;
    }
    const target = lessons.find((l) => l.id === lessonId);
    if (!target) {
      console.warn('[App.tsx] handleRequestCancellation aborted: lesson not found');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const updated: Lesson = {
        ...target,
        status: 'Cancellation Requested',
        cancellationReason: reason,
        cancellationRequestedBy: 'student',
        cancellationRequestedAt: new Date().toISOString(),
      };

      setLessons((prev) => {
        const next = prev.map((l) => l.id === lessonId ? updated : l);
        setTutorLocalCache(currentUser.userId, { lessons: next });
        return next;
      });

      console.log('[App.tsx] handleRequestCancellation saving to Firestore...');
      await saveLessonToFirestore(currentUser.userId, updated);
      console.log('[App.tsx] handleRequestCancellation saved to Firestore successfully');
      api.syncCloudData({ lessons: [updated] }).catch((err) => {
        console.warn('[App.tsx] handleRequestCancellation fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleRequestCancellation failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleAcceptCancellation = (lessonId: string) => {
    console.log('[App.tsx] handleAcceptCancellation triggered for lessonId:', lessonId);
    handleCancelLesson(lessonId, undefined, true);
  };

  const handleRejectCancellation = async (lessonId: string) => {
    console.log('[App.tsx] handleRejectCancellation triggered for lessonId:', lessonId);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleRejectCancellation aborted: no currentUser.userId');
      return;
    }
    const target = lessons.find((l) => l.id === lessonId);
    if (!target) {
      console.warn('[App.tsx] handleRejectCancellation aborted: lesson not found');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const updated: Lesson = {
        ...target,
        status: 'Scheduled',
      };

      setLessons((prev) => {
        const next = prev.map((l) => l.id === lessonId ? updated : l);
        setTutorLocalCache(currentUser.userId, { lessons: next });
        return next;
      });

      console.log('[App.tsx] handleRejectCancellation saving to Firestore...');
      await saveLessonToFirestore(currentUser.userId, updated);
      console.log('[App.tsx] handleRejectCancellation saved to Firestore successfully');
      api.syncCloudData({ lessons: [updated] }).catch((err) => {
        console.warn('[App.tsx] handleRejectCancellation fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleRejectCancellation failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleUpdateLessonPaymentStatus = async (lessonId: string, status: PaymentStatus) => {
    console.log('[App.tsx] handleUpdateLessonPaymentStatus triggered:', { lessonId, status });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleUpdateLessonPaymentStatus aborted: no currentUser.userId');
      return;
    }
    const target = lessons.find((l) => l.id === lessonId);
    if (!target) {
      console.warn('[App.tsx] handleUpdateLessonPaymentStatus aborted: lesson not found');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const updated: Lesson = { ...target, paymentStatus: status };

      setLessons((prev) => {
        const next = prev.map((l) => l.id === lessonId ? updated : l);
        setTutorLocalCache(currentUser.userId, { lessons: next });
        return next;
      });

      console.log('[App.tsx] handleUpdateLessonPaymentStatus saving to Firestore...');
      await saveLessonToFirestore(currentUser.userId, updated);
      console.log('[App.tsx] handleUpdateLessonPaymentStatus saved to Firestore successfully');
      api.syncCloudData({ lessons: [updated] }).catch((err) => {
        console.warn('[App.tsx] handleUpdateLessonPaymentStatus fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleUpdateLessonPaymentStatus failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleToggleLessonCompletion = async (lessonId: string) => {
    console.log('[App.tsx] handleToggleLessonCompletion triggered for lessonId:', lessonId);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleToggleLessonCompletion aborted: no currentUser.userId');
      return;
    }
    const target = lessons.find((l) => l.id === lessonId);
    if (!target) {
      console.warn('[App.tsx] handleToggleLessonCompletion aborted: lesson not found');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const newStatus = target.status === 'Completed' ? 'Scheduled' : 'Completed';
      const nowIso = new Date().toISOString();
      const updated: Lesson = {
        ...target,
        status: newStatus as Lesson['status'],
        completedAt: newStatus === 'Completed' ? (target.completedAt || nowIso) : '',
        updatedAt: nowIso,
        ownerUserId: currentUser.userId,
      };
      console.log('[App.tsx] handleToggleLessonCompletion new status:', newStatus);

      const nextLessons = lessons.map((l) => l.id === lessonId ? updated : l);
      setLessons(nextLessons);

      // Package remaining hours reflects bought packages minus lessons done!
      const nextPackages = syncPackageBalances(target.studentId, packages, nextLessons);
      setPackages(nextPackages);
      setTutorLocalCache(currentUser.userId, { lessons: nextLessons, packages: nextPackages });

      // Clear portal cache so any portal views immediately get updated status
      api.clearPortalCache();

      // Fast concurrent sync to local Express database and Firestore
      const syncPromise = api.syncCloudData({ lessons: nextLessons, packages: nextPackages });
      const fbLessonPromise = saveLessonToFirestore(currentUser.userId, updated);
      const studentPkgs = nextPackages.filter((p) => p && p.studentId === target.studentId);
      const fbPkgPromises = studentPkgs.map((p) => savePackageToFirestore(currentUser.userId, p));

      await Promise.allSettled([syncPromise, fbLessonPromise, ...fbPkgPromises]);
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleToggleLessonCompletion failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  // 9. Handlers for Settings & Data Import
  const handleSaveSettings = async (newSettings: AppSettings) => {
    console.log('[App.tsx] handleSaveSettings triggered:', {
      tutorName: newSettings.tutorName,
      tutorEmail: newSettings.tutorEmail,
      currency: newSettings.currency,
      timezone: newSettings.timezone,
      defaultHourlyRate: newSettings.defaultHourlyRate,
    });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSaveSettings aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');
      setSettings(newSettings);
      setCurrentUser((prev) => prev ? {
        ...prev,
        name: newSettings.tutorName || prev.name,
        businessName: newSettings.businessName || prev.businessName,
        email: newSettings.tutorEmail || prev.email,
      } : null);
      setTutorLocalCache(currentUser.userId, { settings: newSettings });

      console.log('[App.tsx] handleSaveSettings saving settings to Firestore...');
      await saveUserSettingsToFirestore(currentUser.userId, newSettings);
      console.log('[App.tsx] handleSaveSettings settings saved to Firestore successfully');
      api.syncCloudData({ settings: newSettings }).catch((err) => {
        console.warn('[App.tsx] handleSaveSettings fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSaveSettings failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  // 10. Handlers for Academic Progress Reports & Multi-Subject Management
  const handleSaveProgressReport = async (savedReport: StudentProgressReport) => {
    console.log('[App.tsx] handleSaveProgressReport triggered for report:', {
      id: savedReport.id,
      studentId: savedReport.studentId,
      subject: savedReport.subject,
      periodType: savedReport.periodType,
    });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSaveProgressReport aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      setProgressReports((prev) => {
        const idx = prev.findIndex((r) => r.id === savedReport.id);
        const next = idx >= 0 ? prev.map((r) => r.id === savedReport.id ? savedReport : r) : [savedReport, ...prev];
        setTutorLocalCache(currentUser.userId, { progressReports: next });
        return next;
      });

      console.log('[App.tsx] handleSaveProgressReport saving to Firestore...');
      await saveProgressReportToFirestore(currentUser.userId, savedReport);
      console.log('[App.tsx] handleSaveProgressReport saved to Firestore successfully');
      api.syncCloudData({ progressReports: [savedReport] }).catch((err) => {
        console.warn('[App.tsx] handleSaveProgressReport fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSaveProgressReport failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleDeleteProgressReport = async (reportId: string) => {
    console.log('[App.tsx] handleDeleteProgressReport triggered for reportId:', reportId);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleDeleteProgressReport aborted: no currentUser.userId');
      return;
    }
    const rep = progressReports.find((r) => r.id === reportId);
    try {
      setCloudSyncStatus('syncing');

      setProgressReports((prev) => {
        const next = prev.filter((r) => r.id !== reportId);
        setTutorLocalCache(currentUser.userId, { progressReports: next });
        return next;
      });

      console.log('[App.tsx] handleDeleteProgressReport deleting from Firestore...');
      await deleteProgressReportFromFirestore(currentUser.userId, reportId, rep?.shareToken);
      console.log('[App.tsx] handleDeleteProgressReport deleted successfully');
      api.syncCloudData({ progressReports: progressReports.filter((r) => r.id !== reportId) }).catch((err) => {
        console.warn('[App.tsx] handleDeleteProgressReport fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleDeleteProgressReport failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  // 11. Handlers for Automatic Homework Maker
  const handleSaveHomework = async (savedAssignment: HomeworkAssignment) => {
    console.log('[App.tsx] handleSaveHomework triggered for assignment:', savedAssignment.id);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleSaveHomework aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      setHomeworkList((prev) => {
        const idx = prev.findIndex((h) => h.id === savedAssignment.id);
        const next = idx >= 0 ? prev.map((h) => h.id === savedAssignment.id ? savedAssignment : h) : [savedAssignment, ...prev];
        setTutorLocalCache(currentUser.userId, { homework: next });
        return next;
      });

      console.log('[App.tsx] handleSaveHomework saving to Firestore...');
      await saveHomeworkToFirestore(currentUser.userId, savedAssignment);
      console.log('[App.tsx] handleSaveHomework saved to Firestore successfully');
      api.syncCloudData({ homework: [savedAssignment] }).catch((err) => {
        console.warn('[App.tsx] handleSaveHomework fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleSaveHomework failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleDeleteHomework = async (assignmentId: string) => {
    console.log('[App.tsx] handleDeleteHomework triggered for assignmentId:', assignmentId);
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleDeleteHomework aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      setHomeworkList((prev) => {
        const next = prev.filter((h) => h.id !== assignmentId);
        setTutorLocalCache(currentUser.userId, { homework: next });
        return next;
      });

      console.log('[App.tsx] handleDeleteHomework deleting from Firestore...');
      await deleteHomeworkFromFirestore(currentUser.userId, assignmentId);
      console.log('[App.tsx] handleDeleteHomework deleted successfully');
      api.syncCloudData({ homework: homeworkList.filter((h) => h.id !== assignmentId) }).catch((err) => {
        console.warn('[App.tsx] handleDeleteHomework fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleDeleteHomework failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleUpdateStudentSubjects = async (studentId: string, updatedSubjects: string[]) => {
    console.log('[App.tsx] handleUpdateStudentSubjects triggered:', { studentId, updatedSubjects });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleUpdateStudentSubjects aborted: no currentUser.userId');
      return;
    }
    const target = students.find((s) => s.id === studentId);
    if (!target) {
      console.warn('[App.tsx] handleUpdateStudentSubjects aborted: student not found');
      return;
    }

    try {
      setCloudSyncStatus('syncing');
      const updated: Student = { ...target, subjects: updatedSubjects };

      setStudents((prev) => {
        const next = prev.map((s) => s.id === studentId ? updated : s);
        setTutorLocalCache(currentUser.userId, { students: next });
        return next;
      });

      console.log('[App.tsx] handleUpdateStudentSubjects saving to Firestore...');
      await saveStudentToFirestore(currentUser.userId, updated);
      console.log('[App.tsx] handleUpdateStudentSubjects saved successfully');
      api.syncCloudData({ students: [updated] }).catch((err) => {
        console.warn('[App.tsx] handleUpdateStudentSubjects fallback sync warning:', err);
      });
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleUpdateStudentSubjects failed with error:', err);
      setCloudSyncStatus('error');
    }
  };

  const handleImportData = async (
    data: {
      students: Student[];
      packages: LessonPackage[];
      lessons: Lesson[];
      settings: AppSettings;
      proposals?: ScheduleProposal[];
      progressReports?: StudentProgressReport[];
      homework?: HomeworkAssignment[];
    },
    mode: 'merge' | 'replace' = 'replace'
  ) => {
    console.log('[App.tsx] handleImportData triggered with mode:', mode, {
      studentCount: data.students?.length || 0,
      packageCount: data.packages?.length || 0,
      lessonCount: data.lessons?.length || 0,
      proposalCount: data.proposals?.length || 0,
      reportCount: data.progressReports?.length || 0,
      homeworkCount: data.homework?.length || 0,
    });
    if (!currentUser?.userId) {
      console.warn('[App.tsx] handleImportData aborted: no currentUser.userId');
      return;
    }
    try {
      setCloudSyncStatus('syncing');

      if (mode === 'replace') {
        const newStudents = data.students || [];
        const newPackages = data.packages || [];
        const newLessons = data.lessons || [];
        const newProposals = data.proposals || [];
        const newReports = data.progressReports || [];
        const newHomework = data.homework || [];
        const newSettings = data.settings || DEFAULT_SETTINGS;

        setStudents(newStudents);
        setPackages(newPackages);
        setLessons(newLessons);
        setProposals(newProposals);
        setProgressReports(newReports);
        setHomeworkList(newHomework);
        setSettings(newSettings);

        setTutorLocalCache(currentUser.userId, {
          students: newStudents,
          packages: newPackages,
          lessons: newLessons,
          proposals: newProposals,
          progressReports: newReports,
          homework: newHomework,
          settings: newSettings,
        }, true);
      } else {
        // Merge mode
        setStudents((prev) => {
          const map = new Map<string, Student>(prev.map((s) => [s.id, s]));
          (data.students || []).forEach((s) => map.set(s.id, s));
          const next = Array.from(map.values());
          setTutorLocalCache(currentUser.userId, { students: next });
          return next;
        });
        setPackages((prev) => {
          const map = new Map<string, LessonPackage>(prev.map((p) => [p.id, p]));
          (data.packages || []).forEach((p) => map.set(p.id, p));
          const next = Array.from(map.values());
          setTutorLocalCache(currentUser.userId, { packages: next });
          return next;
        });
        setLessons((prev) => {
          const map = new Map<string, Lesson>(prev.map((l) => [l.id, l]));
          (data.lessons || []).forEach((l) => map.set(l.id, l));
          const next = Array.from(map.values());
          setTutorLocalCache(currentUser.userId, { lessons: next });
          return next;
        });
        setProposals((prev) => {
          const map = new Map<string, ScheduleProposal>(prev.map((pr) => [pr.id, pr]));
          (data.proposals || []).forEach((pr) => map.set(pr.id, pr));
          const next = Array.from(map.values());
          setTutorLocalCache(currentUser.userId, { proposals: next });
          return next;
        });
        setProgressReports((prev) => {
          const map = new Map<string, StudentProgressReport>(prev.map((r) => [r.id, r]));
          (data.progressReports || []).forEach((r) => map.set(r.id, r));
          const next = Array.from(map.values());
          setTutorLocalCache(currentUser.userId, { progressReports: next });
          return next;
        });
        if (data.homework) {
          setHomeworkList((prev) => {
            const map = new Map<string, HomeworkAssignment>(prev.map((h) => [h.id, h]));
            (data.homework || []).forEach((h) => map.set(h.id, h));
            const next = Array.from(map.values());
            setTutorLocalCache(currentUser.userId, { homework: next });
            return next;
          });
        }
        if (data.settings) {
          setSettings((prev) => {
            const next = { ...prev, ...data.settings };
            setTutorLocalCache(currentUser.userId, { settings: next });
            return next;
          });
        }
      }

      console.log('[App.tsx] handleImportData executing authoritative server sync & Firestore dispatch...');
      const isReplace = mode === 'replace';

      // 1. Authoritative sync to Express backend (persisted to server disk and user vault)
      await api.syncCloudData(
        {
          students: isReplace ? (data.students || []) : data.students,
          packages: isReplace ? (data.packages || []) : data.packages,
          lessons: isReplace ? (data.lessons || []) : data.lessons,
          proposals: isReplace ? (data.proposals || []) : data.proposals,
          progressReports: isReplace ? (data.progressReports || []) : data.progressReports,
          homework: isReplace ? (data.homework || []) : data.homework,
          settings: data.settings,
          replaceMode: isReplace,
        },
        isReplace
      );

      // 2. Dispatch to Firestore in background safely
      batchImportTutorData(currentUser.userId, data, mode).catch((err) => {
        console.warn('[App.tsx] Firestore batchImport notice:', err);
      });

      console.log('[App.tsx] handleImportData import succeeded and verified');
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('[App.tsx] handleImportData failed with error:', err);
      setCloudSyncStatus('error');
      throw err;
    }
  };

  // Modal Openers
  const [schedulePreSelectedLesson, setSchedulePreSelectedLesson] = useState<Lesson | undefined>();

  const openScheduleModal = (studentId?: string, date?: string, templateLesson?: Lesson) => {
    console.log('[App.tsx] openScheduleModal triggered:', { studentId, date, templateLessonId: templateLesson?.id });
    setSchedulePreSelectedStudentId(studentId || templateLesson?.studentId);
    setSchedulePreSelectedDate(date || templateLesson?.date);
    setSchedulePreSelectedLesson(templateLesson);
    setIsScheduleModalOpen(true);
  };

  const openAddStudentModal = () => {
    console.log('[App.tsx] openAddStudentModal triggered');
    setStudentToEdit(null);
    setIsStudentModalOpen(true);
  };

  const openEditStudentModal = (student: Student) => {
    console.log('[App.tsx] openEditStudentModal triggered for student:', student.id);
    setStudentToEdit(student);
    setIsStudentModalOpen(true);
  };

  const openPackageModal = (studentId: string) => {
    console.log('[App.tsx] openPackageModal triggered for studentId:', studentId);
    setPackagePreSelectedStudentId(studentId);
    setIsPackageModalOpen(true);
  };

  const openStudentPortalView = (studentId: string) => {
    console.log('[App.tsx] openStudentPortalView triggered for studentId:', studentId);
    setActivePortalStudentId(studentId);
    setCurrentTab('student_portal');
  };

  // -----------------------------------------------------------------
  // VIEW: Initial Loading Screen
  // -----------------------------------------------------------------
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-white">
        <div className="text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600/30 border border-indigo-500/40 text-indigo-400 flex items-center justify-center mx-auto animate-spin">
            <Loader2 className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white tracking-wide">TutorFlow Cloud</h2>
            <p className="text-xs text-slate-400">Verifying secure authentication and cloud database...</p>
          </div>
        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------
  // VIEW: Public Parent Progress Report (Direct URL without Tutor login)
  // -----------------------------------------------------------------
  if (publicReportToken) {
    if (publicReportLoading) {
      return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-white">
          <div className="text-center space-y-4">
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
            <p className="text-xs text-slate-400">Loading student progress report for parent view...</p>
          </div>
        </div>
      );
    }

    if (publicReportError || !publicReportData || !publicReportData.report) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-xl text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Progress Report Link Inactive</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {publicReportError || 'This parent progress report link has expired, was revoked by the tutor, or is invalid.'}
            </p>
            <p className="text-xs text-slate-500">
              Please contact your tutor to request an updated progress report link.
            </p>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-4">
              <button
                onClick={async () => {
                  if (publicReportToken) {
                    setPublicReportLoading(true);
                    setPublicReportError(null);
                    try {
                      const res = await api.fetchPublicProgressReport(publicReportToken, true);
                      if (res && res.report) {
                        setPublicReportData(res);
                      } else {
                        setPublicReportError('Progress report not found or link has expired.');
                      }
                    } catch (e: any) {
                      setPublicReportError(e?.message || 'Failed to load report.');
                    } finally {
                      setPublicReportLoading(false);
                    }
                  }
                }}
                className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <span>Try Again</span>
              </button>
              <button
                onClick={() => {
                  window.location.href = '/';
                }}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Go to Tutor Login</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    const { report, student: pubStudent, tutorInfo, referencedWeeklyReports } = publicReportData;

    return (
      <div className="min-h-screen bg-slate-100 py-8 px-4 sm:px-6 lg:px-8 print:p-0 print:bg-white">
        <div className="max-w-4xl mx-auto space-y-6">
          
          {/* Top Parent Header Info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 p-4 rounded-2xl shadow-xs print:hidden">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-extrabold text-sm">
                {tutorInfo?.businessName ? tutorInfo.businessName.charAt(0) : 'T'}
              </div>
              <div>
                <h1 className="font-extrabold text-sm text-slate-900">
                  {tutorInfo?.businessName || 'Tutoring Academy'} — Parent Progress Portal
                </h1>
                <p className="text-xs text-slate-500">
                  Official Academic Progress Report for {pubStudent?.name || 'Student'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Verified Report</span>
              </span>
            </div>
          </div>

          {/* Canonical Parent Progress Report View */}
          <ParentProgressReportView
            student={pubStudent as any}
            report={report}
            tutorInfo={tutorInfo}
            referencedWeeklyReports={referencedWeeklyReports}
            isPublicView={true}
            showActions={true}
          />

          {/* Footer note */}
          <div className="text-center py-4 text-xs text-slate-400 print:hidden">
            {tutorInfo?.businessName || 'Tutoring Academy'} • Protected Academic Progress Record
          </div>

        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------
  // VIEW: Public Student Portal (Direct URL without Tutor login)
  // -----------------------------------------------------------------
  if (publicPortalToken) {
    if (publicPortalLoading) {
      return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 text-white">
          <div className="text-center space-y-4">
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
            <p className="text-xs text-slate-400">Loading student math lesson portal...</p>
          </div>
        </div>
      );
    }

    if (publicPortalError || !publicPortalData) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200 shadow-xl text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Student Portal Link Inactive</h2>
            <p className="text-sm text-slate-600">
              {publicPortalError || 'This private student link is invalid or expired. Please contact your Math tutor.'}
            </p>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-4">
              <button
                onClick={async () => {
                  if (publicPortalToken) {
                    setPublicPortalLoading(true);
                    setPublicPortalError(null);
                    try {
                      const portalRes = await api.fetchStudentPortal(publicPortalToken, true);
                      if (portalRes && portalRes.student) {
                        setPublicPortalData(portalRes);
                      } else {
                        setPublicPortalError('Student portal not found or link has expired.');
                      }
                    } catch (e: any) {
                      setPublicPortalError(e?.message || 'Failed to load student portal.');
                    } finally {
                      setPublicPortalLoading(false);
                    }
                  }
                }}
                className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <span>Try Again</span>
              </button>
              <button
                onClick={() => {
                  window.location.href = '/';
                }}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Go to Tutor Login</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-100 py-10 px-4">
        <StudentPortal
          students={[publicPortalData.student]}
          packages={publicPortalData.packages || []}
          lessons={publicPortalData.lessons || []}
          proposals={publicPortalData.proposals || []}
          progressReports={publicPortalData.progressReports || []}
          settings={publicPortalData.settings || DEFAULT_SETTINGS}
          activeStudentId={publicPortalData.student.id}
          onSelectStudent={() => {}}
          onReturnToAdmin={() => {
            window.location.href = '/';
          }}
          onSubmitProposal={async (proposalData) => {
            if (publicPortalToken) {
              await api.submitPortalProposal(publicPortalToken, proposalData);
              const updatedData = await api.fetchStudentPortal(publicPortalToken);
              setPublicPortalData(updatedData);
            }
          }}
          onRequestCancellation={async (lessonId, reason) => {
            if (publicPortalToken) {
              await api.requestPortalLessonCancellation(publicPortalToken, lessonId, reason);
              const updatedData = await api.fetchStudentPortal(publicPortalToken);
              setPublicPortalData(updatedData);
            }
          }}
        />
      </div>
    );
  }

  // -----------------------------------------------------------------
  // VIEW: Authentication View (Login, Create Account, Forgot Password)
  // -----------------------------------------------------------------
  if (!currentUser) {
    return <AuthView onAuthSuccess={handleAuthSuccess} onLoginSuccess={handleAuthSuccess} />;
  }

  // -----------------------------------------------------------------
  // VIEW: Main Authenticated Tutor Application
  // -----------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans flex flex-col selection:bg-indigo-500 selection:text-white">
      {/* Top Navigation */}
      <Navbar
        currentUser={currentUser}
        activeTab={currentTab}
        setActiveTab={setCurrentTab}
        settings={settings}
        students={students}
        selectedStudentId={activePortalStudentId}
        setSelectedStudentId={setActivePortalStudentId}
        onOpenScheduleModal={() => openScheduleModal()}
        onOpenSettingsModal={() => setCurrentTab('settings')}
        onLogout={handleLogout}
        cloudSyncStatus={cloudSyncStatus}
      />

      {/* Main Workspace Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12">
        {currentTab === 'dashboard' && (
          <DashboardView
            currentUser={currentUser}
            students={students}
            packages={packages}
            lessons={lessons}
            proposals={proposals}
            progressReports={progressReports}
            settings={settings}
            onOpenScheduleModal={openScheduleModal}
            onOpenAddStudentModal={openAddStudentModal}
            onOpenPackageModal={openPackageModal}
            onSelectStudentForPortal={openStudentPortalView}
            onUpdatePaymentStatus={handleUpdateLessonPaymentStatus}
            onToggleLessonCompletion={handleToggleLessonCompletion}
            onCancelLesson={handleCancelLesson}
            onAcceptProposal={handleAcceptProposal}
            onRejectProposal={handleRejectProposal}
            onAcceptCancellation={handleAcceptCancellation}
            onRejectCancellation={handleRejectCancellation}
            onViewCalendar={() => setCurrentTab('calendar')}
            onViewStudents={() => setCurrentTab('students')}
            onViewDeployment={() => setCurrentTab('gas_deployment')}
          />
        )}

        {currentTab === 'students' && (
          <StudentsView
            students={students}
            packages={packages}
            lessons={lessons}
            progressReports={progressReports}
            settings={settings}
            onOpenAddStudentModal={openAddStudentModal}
            onOpenEditStudentModal={openEditStudentModal}
            onOpenPackageModal={openPackageModal}
            onOpenScheduleModal={openScheduleModal}
            onSelectStudentForPortal={openStudentPortalView}
            onArchiveStudent={handleArchiveStudent}
            onRegenerateToken={handleRegenerateToken}
            onToggleLessonCompletion={handleToggleLessonCompletion}
            onSaveProgressReport={handleSaveProgressReport}
            onDeleteProgressReport={handleDeleteProgressReport}
            onUpdateStudentSubjects={handleUpdateStudentSubjects}
          />
        )}

        {currentTab === 'calendar' && (
          <CalendarView
            lessons={lessons}
            students={students}
            packages={packages}
            settings={settings}
            onOpenScheduleModal={openScheduleModal}
            onUpdateLesson={handleUpdateLesson}
            onToggleLessonCompletion={handleToggleLessonCompletion}
            onCancelLesson={handleCancelLesson}
            onSelectStudentForPortal={openStudentPortalView}
          />
        )}

        {currentTab === 'lessons' && (
          <LessonsListView
            lessons={lessons}
            students={students}
            settings={settings}
            onOpenScheduleModal={openScheduleModal}
            onUpdatePaymentStatus={handleUpdateLessonPaymentStatus}
            onToggleLessonCompletion={handleToggleLessonCompletion}
            onSelectStudentForPortal={openStudentPortalView}
          />
        )}

        {currentTab === 'homework' && (
          <HomeworkView
            students={students}
            homeworkList={homeworkList}
            onSaveHomework={handleSaveHomework}
            onDeleteHomework={handleDeleteHomework}
            settings={settings}
            currentUser={currentUser}
            preselectedStudentId={activePortalStudentId || (students[0]?.id || '')}
          />
        )}

        {currentTab === 'student_portal' && (
          <StudentPortal
            students={students}
            packages={packages}
            lessons={lessons}
            proposals={proposals}
            progressReports={progressReports}
            settings={settings}
            activeStudentId={activePortalStudentId || (students[0]?.id || '')}
            onSelectStudent={setActivePortalStudentId}
            onReturnToAdmin={() => setCurrentTab('dashboard')}
            onSubmitProposal={handleSubmitProposal}
            onRequestCancellation={handleRequestCancellation}
          />
        )}

        {currentTab === 'gas_deployment' && (
          <DeploymentGuideView
            settings={settings}
            onSaveSettings={handleSaveSettings}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsView
            currentUser={currentUser}
            settings={settings}
            students={students}
            packages={packages}
            lessons={lessons}
            proposals={proposals}
            progressReports={progressReports}
            onSaveSettings={handleSaveSettings}
            onImportData={handleImportData}
          />
        )}
      </main>

      {/* Global Action Modals */}
      <ScheduleLessonModal
        isOpen={isScheduleModalOpen}
        onClose={() => {
          setIsScheduleModalOpen(false);
          setSchedulePreSelectedLesson(undefined);
        }}
        students={students}
        packages={packages}
        lessons={lessons}
        settings={settings}
        preSelectedStudentId={schedulePreSelectedStudentId}
        preSelectedDate={schedulePreSelectedDate}
        preSelectedLesson={schedulePreSelectedLesson}
        onScheduleSuccess={(newLessons, updatedPackages) => {
          const list = Array.isArray(newLessons) ? newLessons : [newLessons];
          const hasAnyDeduction = list.some((l) => l.packageDeduction);
          handleSaveLessons(list, hasAnyDeduction);
        }}
      />

      <StudentModal
        isOpen={isStudentModalOpen}
        onClose={() => setIsStudentModalOpen(false)}
        studentToEdit={studentToEdit}
        progressReports={progressReports}
        onSaveStudent={handleSaveStudent}
      />

      <PackageModal
        isOpen={isPackageModalOpen}
        onClose={() => setIsPackageModalOpen(false)}
        students={students}
        preSelectedStudentId={packagePreSelectedStudentId}
        settings={settings}
        onSavePackage={handleSavePackage}
      />
    </div>
  );
}
