import { 
  User, 
  Student, 
  LessonPackage, 
  Lesson, 
  AppSettings, 
  CloudDataPayload, 
  ScheduleProposal, 
  StudentProgressReport,
  HomeworkAssignment,
  HomeworkTopicConfig
} from '../types';
import {
  auth,
  firebaseRegisterUser,
  firebaseLoginUser,
  firebaseEnsureAuthUser,
  firebaseSendPasswordReset,
  firebaseSignOut,
  loadTutorUserData,
  syncAllTutorDataToFirestore,
  loadStudentPortalDataFromFirestore,
  loadPublicProgressReportFromFirestore,
  submitProposalFromPortalToFirestore,
  requestCancelLessonFromPortalInFirestore,
} from '../lib/firebase';
import { getTutorLocalCache, setTutorLocalCache } from './storage';
import { defaultSettings } from '../data/initialData';

const TOKEN_KEY = 'tutor_hub_auth_token_v2';
const USER_VAULT_KEY = 'tutor_hub_user_vault_v2';
const CACHED_DATA_KEY = 'tutor_hub_cached_data_v2';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch (e) {
    console.error('Failed to set token in storage', e);
  }
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_VAULT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setStoredUser(user: User | null): void {
  try {
    if (user) {
      localStorage.setItem(USER_VAULT_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_VAULT_KEY);
    }
  } catch (e) {
    console.error('Failed to set user vault in storage', e);
  }
}

export function getCachedData(): CloudDataPayload | null {
  try {
    const raw = localStorage.getItem(CACHED_DATA_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setCachedData(data: CloudDataPayload | null): void {
  try {
    if (data) {
      localStorage.setItem(CACHED_DATA_KEY, JSON.stringify(data));
    } else {
      localStorage.removeItem(CACHED_DATA_KEY);
    }
  } catch (e) {
    console.error('Failed to set cached data', e);
  }
}

/**
 * Merges multiple lists of entities safely by ID.
 * - Protects newer timestamps (updatedAt).
 * - For lessons, strictly protects 'Completed' status against accidental reversion from older caches.
 */
export function mergeEntityLists<T extends { id: string; updatedAt?: string; status?: string; completedAt?: string }>(
  ...sources: (T[] | undefined)[]
): T[] {
  const map = new Map<string, T>();

  sources.forEach((list) => {
    if (!Array.isArray(list)) return;
    list.forEach((incoming) => {
      if (!incoming || !incoming.id) return;
      const existing = map.get(incoming.id);
      if (!existing) {
        if (incoming.status === 'Completed' && !incoming.completedAt) {
          map.set(incoming.id, { ...incoming, completedAt: incoming.updatedAt || new Date().toISOString() });
        } else {
          map.set(incoming.id, incoming);
        }
        return;
      }

      // Check timestamps if both exist
      const existingTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
      const incomingTime = incoming.updatedAt ? new Date(incoming.updatedAt).getTime() : 0;

      const preservedCompletedAt = incoming.status === 'Completed'
        ? (incoming.completedAt || existing.completedAt || incoming.updatedAt || existing.updatedAt || new Date().toISOString())
        : (existing.status === 'Completed' && incoming.status !== 'Scheduled'
            ? (existing.completedAt || incoming.completedAt || new Date().toISOString())
            : (incoming.completedAt ?? existing.completedAt));

      if (incomingTime > existingTime) {
        const finalStatus = incoming.status || existing.status;
        map.set(incoming.id, {
          ...existing,
          ...incoming,
          status: finalStatus,
          completedAt: finalStatus === 'Completed' ? preservedCompletedAt : (finalStatus === 'Scheduled' ? '' : incoming.completedAt),
        });
      } else if (existingTime > incomingTime) {
        map.set(incoming.id, {
          ...incoming,
          ...existing,
          completedAt: existing.status === 'Completed' ? (existing.completedAt || preservedCompletedAt) : existing.completedAt,
        });
      } else {
        // Equal or missing timestamps: protect 'Completed' status so progress is never lost
        if (existing.status === 'Completed' && incoming.status !== 'Completed') {
          map.set(incoming.id, {
            ...incoming,
            ...existing,
            status: 'Completed',
            completedAt: existing.completedAt || preservedCompletedAt,
          });
        } else if (incoming.status === 'Completed' && existing.status !== 'Completed') {
          map.set(incoming.id, {
            ...existing,
            ...incoming,
            status: 'Completed',
            completedAt: incoming.completedAt || preservedCompletedAt,
          });
        } else {
          const finalStatus = incoming.status || existing.status;
          map.set(incoming.id, {
            ...existing,
            ...incoming,
            completedAt: finalStatus === 'Completed' ? preservedCompletedAt : incoming.completedAt,
          });
        }
      }
    });
  });

  return Array.from(map.values());
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  let token = getStoredToken();
  const storedUser = getStoredUser();
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (!token && storedUser?.userId) {
    token = `tok_${storedUser.userId}_${Date.now().toString(36)}`;
    setStoredToken(token);
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (storedUser) {
    headers.set('x-user-id', storedUser.userId);
    headers.set('x-user-email', storedUser.email);
    headers.set('x-user-name', storedUser.name || '');
    if (storedUser.businessName) {
      headers.set('x-business-name', storedUser.businessName);
    }
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || `HTTP error ${response.status}`);
  }

  return data as T;
}

export const api = {
  // -------------------------------------------------------------
  // AUTHENTICATION
  // -------------------------------------------------------------
  async register(params: {
    name: string;
    email: string;
    password: string;
    confirmPassword?: string;
    businessName?: string;
  }): Promise<{ user: User; token: string; message: string }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const displayName = params.name.trim();
    const businessName = params.businessName?.trim() || `${displayName}'s Math Tutoring`;
    let registeredUser: User | null = null;
    let token: string = `tok_${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`;

    // 1. Primary: Register with Firebase Auth & Cloud Firestore
    try {
      const fbRes = await firebaseRegisterUser({
        name: displayName,
        email: normalizedEmail,
        password: params.password,
        businessName: businessName,
      });
      registeredUser = fbRes.user;
    } catch (fbErr: any) {
      console.warn('Firebase registration notice:', fbErr?.code || fbErr?.message);
      if (fbErr?.code === 'auth/email-already-in-use') {
        // Try logging into Firebase Auth with the provided password
        try {
          const loginRes = await firebaseLoginUser(normalizedEmail, params.password);
          registeredUser = loginRes.user;
        } catch {
          throw new Error('An account with this email already exists. Please sign in with your password.');
        }
      } else if (fbErr?.code === 'auth/weak-password') {
        throw new Error('Password must be at least 6 characters long.');
      } else if (fbErr?.code === 'auth/invalid-email') {
        throw new Error('Please enter a valid email address.');
      }
      // For network/config errors in preview environment, we continue to server registration fallback
    }

    // 2. Also register on server backend to persist server DB and session token
    try {
      const serverRes = await request<{ user: User; token: string; message: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: displayName,
          email: normalizedEmail,
          password: params.password,
          confirmPassword: params.confirmPassword,
          businessName: businessName,
          userId: registeredUser?.userId,
        }),
      });
      if (serverRes?.token) {
        token = serverRes.token;
      }
      if (!registeredUser && serverRes?.user) {
        registeredUser = serverRes.user;
      }
    } catch (serverErr: any) {
      console.warn('Server registration notice:', serverErr?.message);
      if (!registeredUser) {
        // Check if user is already registered on server and can log in with given password
        try {
          const loginRes = await request<{ user: User; token: string }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: normalizedEmail, password: params.password }),
          });
          if (loginRes?.user) {
            registeredUser = loginRes.user;
            token = loginRes.token;
          }
        } catch {
          throw new Error(serverErr?.message || 'Registration failed. Please check your details.');
        }
      }
    }

    if (!registeredUser) {
      registeredUser = {
        userId: `usr_${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`,
        name: displayName,
        email: normalizedEmail,
        businessName: businessName,
        createdAt: new Date().toISOString(),
      };
    }

    setStoredToken(token);
    setStoredUser(registeredUser);

    return {
      user: registeredUser,
      token,
      message: 'Account registered successfully.',
    };
  },

  async login(params: {
    email: string;
    password: string;
  }): Promise<{ user: User; token: string; message: string }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    let token: string = getStoredToken() || `tok_${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`;
    let loggedInUser: User | null = null;
    let loginError: string | null = null;

    // 1. Primary: Authenticate with Firebase Auth
    try {
      const fbRes = await firebaseLoginUser(normalizedEmail, params.password);
      loggedInUser = fbRes.user;
    } catch (fbErr: any) {
      console.warn('Firebase login attempt notice:', fbErr?.code || fbErr?.message);
      if (fbErr?.code === 'auth/wrong-password') {
        loginError = 'Incorrect password. Please verify your password or use Reset Password.';
      } else if (fbErr?.code === 'auth/too-many-requests') {
        loginError = 'Access temporarily disabled due to failed attempts. Please reset your password or try again later.';
      }
    }

    // 2. Synchronize / fallback with server session
    try {
      const serverRes = await request<{ user: User; token: string; message: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ 
          email: normalizedEmail, 
          password: params.password, 
          userId: loggedInUser?.userId 
        }),
      });
      if (serverRes?.token) {
        token = serverRes.token;
      }
      if (!loggedInUser && serverRes?.user) {
        loggedInUser = serverRes.user;
      }
    } catch (serverErr: any) {
      console.warn('Server session sync note:', serverErr?.message);
      if (!loggedInUser) {
        const rawMsg = serverErr?.message || '';
        if (rawMsg.includes('Input buffers') || rawMsg.includes('timingSafeEqual') || rawMsg.includes('byte length')) {
          loginError = 'Invalid email or password. Please check your credentials or reset your password.';
        } else if (!loginError) {
          loginError = rawMsg;
        }
      }
    }

    // 3. Fallback: Check local vault if user logged in previously on this device
    if (!loggedInUser) {
      const stored = getStoredUser();
      if (stored && stored.email.toLowerCase() === normalizedEmail) {
        loggedInUser = stored;
      }
    }

    if (!loggedInUser) {
      throw new Error(loginError || 'Invalid email or password. Please verify your credentials or create a new account.');
    }

    // Keep Firebase Auth in sync in the background so both layers are always authenticated
    firebaseEnsureAuthUser(normalizedEmail, params.password, loggedInUser.name).catch(() => {});

    setStoredToken(token);
    setStoredUser(loggedInUser);

    return {
      user: loggedInUser,
      token,
      message: 'Login successful.',
    };
  },

  async logout(): Promise<void> {
    try {
      await Promise.allSettled([
        firebaseSignOut(),
        request('/api/auth/logout', { method: 'POST' }),
      ]);
    } catch {
      // Ignore network errors during logout
    } finally {
      setStoredToken(null);
      setStoredUser(null);
    }
  },

  async getMe(): Promise<{ user: User }> {
    // 1. Check active Firebase Auth user
    const currentFbUser = auth.currentUser;
    if (currentFbUser) {
      const vaultUser = getStoredUser();
      const user: User = {
        userId: currentFbUser.uid,
        name: currentFbUser.displayName || vaultUser?.name || currentFbUser.email?.split('@')[0] || 'Tutor',
        email: currentFbUser.email || vaultUser?.email || '',
        businessName: vaultUser?.businessName || `${currentFbUser.displayName || 'Tutor'}'s Math Tutoring`,
        createdAt: vaultUser?.createdAt || new Date().toISOString(),
      };
      setStoredUser(user);
      return { user };
    }

    // 2. Check local persistent vault
    const vaultUser = getStoredUser();
    const token = getStoredToken();

    // 3. Verify with server API
    if (token) {
      try {
        const serverRes = await request<{ user: User }>('/api/auth/me');
        if (serverRes && serverRes.user) {
          setStoredUser(serverRes.user);
          return serverRes;
        }
      } catch (err) {
        console.warn('Server session verification note:', err);
      }
    }

    // If server restarted but we have vaultUser, restore seamlessly
    if (vaultUser) {
      return { user: vaultUser };
    }

    throw new Error('Not authenticated.');
  },

  async forgotPassword(email: string): Promise<{ message: string; demoResetCode?: string }> {
    let message = 'Password reset instructions have been generated.';
    let demoResetCode: string | undefined;

    try {
      await firebaseSendPasswordReset(email);
      message = 'A password reset link has been sent to your email address.';
    } catch (fbErr: any) {
      console.warn('Firebase reset email notice:', fbErr?.message);
    }

    try {
      const serverRes = await request<{ message: string; demoResetCode?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      if (serverRes.demoResetCode) {
        demoResetCode = serverRes.demoResetCode;
      }
    } catch (e) {
      console.warn('Server reset code request notice:', e);
    }

    return { message, demoResetCode };
  },

  async resetPassword(params: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword?: string;
  }): Promise<{ message: string }> {
    return request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  // -------------------------------------------------------------
  // CLOUD DATA PERSISTENCE & SYNCHRONIZATION
  // -------------------------------------------------------------
  async fetchCloudData(): Promise<CloudDataPayload> {
    const user = getStoredUser();
    let firestoreData: CloudDataPayload | null = null;
    let serverData: CloudDataPayload | null = null;

    // Load from Cloud Firestore and backend server in parallel
    const [fbResult, serverResult] = await Promise.allSettled([
      user?.userId ? loadTutorUserData(user.userId) : Promise.reject('No user ID'),
      request<CloudDataPayload>('/api/data'),
    ]);

    if (fbResult.status === 'fulfilled' && fbResult.value) {
      const fbData = fbResult.value;
      if (fbData.students.length > 0 || fbData.packages.length > 0 || fbData.lessons.length > 0 || fbData.proposals.length > 0 || fbData.progressReports.length > 0) {
        firestoreData = {
          students: fbData.students,
          packages: fbData.packages,
          lessons: fbData.lessons,
          proposals: fbData.proposals,
          progressReports: fbData.progressReports,
          settings: fbData.settings,
        };
      }
    }

    if (serverResult.status === 'fulfilled' && serverResult.value) {
      serverData = serverResult.value;
    }

    // Check cached data for fast recovery
    const userCache = user?.userId ? getTutorLocalCache(user.userId) : null;

    // Prioritize authoritative sources:
    // If the server answered, serverData is authoritative for this account.
    // If Firestore also returned, reconcile them.
    // If neither server nor Firestore answered, fallback to userCache.
    let bestStudents: Student[] = [];
    let bestPackages: LessonPackage[] = [];
    let bestLessons: Lesson[] = [];
    let bestProposals: ScheduleProposal[] = [];
    let bestReports: StudentProgressReport[] = [];
    let bestHomework: HomeworkAssignment[] = [];
    let bestSettings: AppSettings | undefined = undefined;

    if (serverData && (serverData.students?.length || serverData.packages?.length || serverData.lessons?.length || (serverData as any).homework?.length || serverData.progressReports?.length)) {
      bestStudents = serverData.students || [];
      bestPackages = serverData.packages || [];
      bestLessons = serverData.lessons || [];
      bestProposals = serverData.proposals || [];
      bestReports = serverData.progressReports || [];
      bestHomework = (serverData as any).homework || [];
      bestSettings = serverData.settings;

      if (firestoreData) {
        bestStudents = mergeEntityLists(bestStudents, firestoreData.students);
        bestPackages = mergeEntityLists(bestPackages, firestoreData.packages);
        bestLessons = mergeEntityLists(bestLessons, firestoreData.lessons);
        bestProposals = mergeEntityLists(bestProposals, firestoreData.proposals);
        bestReports = mergeEntityLists(bestReports, firestoreData.progressReports);
        bestSettings = firestoreData.settings || bestSettings;
      }

      // Merge local user cache so any recent offline/tab changes (e.g. marked as Completed) are preserved
      if (userCache) {
        bestStudents = mergeEntityLists(bestStudents, userCache.students);
        bestPackages = mergeEntityLists(bestPackages, userCache.packages);
        bestLessons = mergeEntityLists(bestLessons, userCache.lessons);
        bestProposals = mergeEntityLists(bestProposals, userCache.proposals);
        bestReports = mergeEntityLists(bestReports, userCache.progressReports);
        if (userCache.homework) bestHomework = mergeEntityLists(bestHomework, userCache.homework);
      }
    } else if (firestoreData && (firestoreData.students?.length || firestoreData.packages?.length || firestoreData.lessons?.length || firestoreData.progressReports?.length)) {
      bestStudents = firestoreData.students || [];
      bestPackages = firestoreData.packages || [];
      bestLessons = firestoreData.lessons || [];
      bestProposals = firestoreData.proposals || [];
      bestReports = firestoreData.progressReports || [];
      bestSettings = firestoreData.settings;

      if (userCache) {
        bestStudents = mergeEntityLists(bestStudents, userCache.students);
        bestPackages = mergeEntityLists(bestPackages, userCache.packages);
        bestLessons = mergeEntityLists(bestLessons, userCache.lessons);
        bestProposals = mergeEntityLists(bestProposals, userCache.proposals);
        bestReports = mergeEntityLists(bestReports, userCache.progressReports);
        if (userCache.homework) bestHomework = mergeEntityLists(bestHomework, userCache.homework);
      }
    } else if (userCache && (userCache.students?.length || userCache.packages?.length || userCache.lessons?.length || userCache.homework?.length || userCache.progressReports?.length)) {
      bestStudents = userCache.students || [];
      bestPackages = userCache.packages || [];
      bestLessons = userCache.lessons || [];
      bestProposals = userCache.proposals || [];
      bestReports = userCache.progressReports || [];
      bestHomework = userCache.homework || [];
      bestSettings = userCache.settings;
    } else {
      bestStudents = serverData?.students || [];
      bestPackages = serverData?.packages || [];
      bestLessons = serverData?.lessons || [];
      bestProposals = serverData?.proposals || [];
      bestReports = serverData?.progressReports || [];
      bestHomework = (serverData as any)?.homework || [];
      bestSettings = serverData?.settings || userCache?.settings;

      if (userCache) {
        bestStudents = mergeEntityLists(bestStudents, userCache.students);
        bestPackages = mergeEntityLists(bestPackages, userCache.packages);
        bestLessons = mergeEntityLists(bestLessons, userCache.lessons);
        bestProposals = mergeEntityLists(bestProposals, userCache.proposals);
        bestReports = mergeEntityLists(bestReports, userCache.progressReports);
        if (userCache.homework) bestHomework = mergeEntityLists(bestHomework, userCache.homework);
      }
    }

    const bestData: CloudDataPayload = {
      students: bestStudents,
      packages: bestPackages,
      lessons: bestLessons,
      proposals: bestProposals,
      progressReports: bestReports,
      homework: bestHomework,
      settings: (bestSettings || defaultSettings) as any,
    };

    // Cache best data locally
    setCachedData(bestData);
    if (user?.userId) {
      setTutorLocalCache(user.userId, {
        students: bestStudents,
        packages: bestPackages,
        lessons: bestLessons,
        proposals: bestProposals,
        progressReports: bestReports,
        homework: bestHomework,
        settings: bestSettings,
      });

      // Synchronize reconciled authoritative state back to server
      request('/api/data/sync', {
        method: 'POST',
        body: JSON.stringify({ ...bestData, replaceMode: true }),
      }).catch((syncNotice) => console.warn('Reconciled server background sync note:', syncNotice));
    }

    return bestData;
  },

  async syncCloudData(
    payload: {
      students?: Student[];
      packages?: LessonPackage[];
      lessons?: Lesson[];
      proposals?: ScheduleProposal[];
      progressReports?: StudentProgressReport[];
      homework?: HomeworkAssignment[];
      settings?: AppSettings;
      replaceMode?: boolean;
    },
    replaceMode: boolean = false
  ): Promise<{ message: string; data: CloudDataPayload }> {
    const isReplace = Boolean(replaceMode || payload.replaceMode);
    const user = getStoredUser();
    const userCache = user?.userId ? getTutorLocalCache(user.userId) : null;
    const globalCached = getCachedData();

    let updatedPayload: CloudDataPayload;

    if (isReplace) {
      // In replace mode (e.g. restore backup), DO NOT merge with previous states!
      updatedPayload = {
        students: payload.students || [],
        packages: payload.packages || [],
        lessons: payload.lessons || [],
        proposals: payload.proposals || [],
        progressReports: payload.progressReports || [],
        homework: payload.homework || [],
        settings: payload.settings || userCache?.settings || globalCached?.settings || defaultSettings,
      };
    } else {
      const baseStudents = userCache?.students || globalCached?.students || [];
      const basePackages = userCache?.packages || globalCached?.packages || [];
      const baseLessons = userCache?.lessons || globalCached?.lessons || [];
      const baseProposals = userCache?.proposals || globalCached?.proposals || [];
      const baseReports = userCache?.progressReports || globalCached?.progressReports || [];
      const baseHomework = userCache?.homework || globalCached?.homework || [];
      const baseSettings = userCache?.settings || globalCached?.settings;

      updatedPayload = {
        students: mergeEntityLists(baseStudents, payload.students),
        packages: mergeEntityLists(basePackages, payload.packages),
        lessons: mergeEntityLists(baseLessons, payload.lessons),
        proposals: mergeEntityLists(baseProposals, payload.proposals),
        progressReports: mergeEntityLists(baseReports, payload.progressReports),
        homework: mergeEntityLists(baseHomework, payload.homework),
        settings: payload.settings ? { ...(baseSettings || {}), ...payload.settings } : baseSettings,
      };
    }
    
    setCachedData(updatedPayload);

    if (user?.userId) {
      setTutorLocalCache(user.userId, {
        students: updatedPayload.students,
        packages: updatedPayload.packages,
        lessons: updatedPayload.lessons,
        proposals: updatedPayload.proposals,
        progressReports: updatedPayload.progressReports,
        homework: updatedPayload.homework,
        settings: updatedPayload.settings,
      });
    }

    // Clear portal cache so any immediate portal views reflect latest state
    this.clearPortalCache();

    // 1. Persist to Express backend FIRST with highest priority (fast local endpoint)
    let serverRes: { message: string; data: CloudDataPayload } | null = null;
    try {
      serverRes = await request<{ message: string; data: CloudDataPayload }>('/api/data/sync', {
        method: 'POST',
        body: JSON.stringify({ ...updatedPayload, replaceMode: isReplace }),
      });
    } catch (serverErr) {
      console.warn('Server sync notice, client cache preserved:', serverErr);
    }

    // 2. Persist to Cloud Firestore in parallel with a non-blocking timeout race
    if (user?.userId) {
      const firestoreTimeout = new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore sync timeout')), 2500)
      );
      Promise.race([syncAllTutorDataToFirestore(user.userId, updatedPayload), firestoreTimeout]).catch((fbErr) => {
        console.warn('Firestore sync notice (non-blocking):', fbErr?.message || fbErr);
      });
    }

    return (
      serverRes || {
        message: 'Synchronized with cloud and local storage.',
        data: updatedPayload,
      }
    );
  },

  // -------------------------------------------------------------
  // LOCAL RECOVERY UTILITIES (For offline/preview portal links)
  // -------------------------------------------------------------
  recoverPortalFromLocalStorage(token: string): any | null {
    try {
      const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
      const lower = cleanToken.toLowerCase();

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('tutor_vault_') || key === 'tutor_hub_cached_data_v2')) {
          try {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            const students: Student[] = parsed.students || [];
            const student = students.find(
              (s) =>
                s.portalToken === cleanToken ||
                s.id === cleanToken ||
                s.portalToken?.toLowerCase() === lower ||
                s.id?.toLowerCase() === lower
            );
            if (student) {
              const packages = (parsed.packages || []).filter((p: any) => p.studentId === student.id);
              const lessons = (parsed.lessons || []).filter((l: any) => l.studentId === student.id);
              const proposals = (parsed.proposals || []).filter((pr: any) => pr.studentId === student.id);
              const progressReports = (parsed.progressReports || [])
                .filter((r: any) => r.studentId === student.id && r.sharedWithParent !== false)
                .map(({ privateTeacherNotes, ...rest }: any) => rest);
              const homework = (parsed.homework || []).filter(
                (h: any) => h.studentId === student.id || h.studentName?.toLowerCase() === student.name.toLowerCase()
              );
              const settings = parsed.settings || defaultSettings;

              return {
                student,
                packages,
                lessons,
                proposals,
                progressReports,
                homework,
                settings,
                tutor: {
                  name: settings.tutorName || 'Teacher Nerel',
                  email: settings.tutorEmail || 'nereljeancalunod@gmail.com',
                  businessName: settings.businessName || "Engr. Nerel's Academy",
                  timezone: settings.timezone || 'Asia/Manila',
                  currency: settings.currency || '₱',
                },
              };
            }
          } catch {
            // Ignore
          }
        }
      }
    } catch (e) {
      console.warn('LocalStorage portal recovery notice:', e);
    }
    return null;
  },

  recoverReportFromLocalStorage(token: string): any | null {
    try {
      const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
      const lower = cleanToken.toLowerCase();

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('tutor_vault_') || key === 'tutor_hub_cached_data_v2')) {
          try {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            const reports: StudentProgressReport[] = parsed.progressReports || [];
            const report = reports.find(
              (r) =>
                (r.shareToken === cleanToken ||
                  r.id === cleanToken ||
                  r.shareToken?.toLowerCase() === lower ||
                  r.id?.toLowerCase() === lower) &&
                r.sharedWithParent !== false
            );
            if (report) {
              const students: Student[] = parsed.students || [];
              const student = students.find((s) => s.id === report.studentId);
              const settings = parsed.settings || defaultSettings;
              const { privateTeacherNotes, ...safeReport } = report;

              return {
                report: safeReport,
                student: {
                  id: student?.id || report.studentId,
                  name: student?.name || 'Student',
                  grade: student?.grade || '',
                  subject: student?.subject || safeReport.subject,
                },
                tutorInfo: {
                  name: settings.tutorName || 'Teacher Nerel',
                  email: settings.tutorEmail || 'nereljeancalunod@gmail.com',
                  businessName: settings.businessName || "Engr. Nerel's Academy",
                  timezone: settings.timezone || 'Asia/Manila',
                  currency: settings.currency || '₱',
                },
                referencedWeeklyReports: [],
              };
            }
          } catch {
            // Ignore
          }
        }
      }
    } catch (e) {
      console.warn('LocalStorage report recovery notice:', e);
    }
    return null;
  },

  // -------------------------------------------------------------
  // AUTOMATIC HOMEWORK MAKER
  // -------------------------------------------------------------
  async generateHomework(params: {
    studentId?: string;
    studentName?: string;
    studentGrade?: string;
    subject: string;
    bookName: string;
    bookUnitOrChapter?: string;
    topics: HomeworkTopicConfig[];
    customInstructions?: string;
    dateAssigned?: string;
    dueDate?: string;
  }): Promise<{ message: string; assignment: HomeworkAssignment }> {
    const res = await request<{ message: string; assignment: HomeworkAssignment }>('/api/homework/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return res;
  },

  // -------------------------------------------------------------
  // PUBLIC STUDENT PORTAL
  // -------------------------------------------------------------
  _portalCache: new Map<string, { data: any; timestamp: number }>(),

  clearPortalCache(token?: string) {
    if (token) {
      const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
      this._portalCache.delete(cleanToken);
      this._portalCache.delete(token);
    } else {
      this._portalCache.clear();
    }
  },

  async fetchStudentPortal(token: string, bypassCache: boolean = false): Promise<any> {
    const t0 = performance.now();
    const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
    const cached = this._portalCache.get(cleanToken);
    const CACHE_TTL_MS = 15000; // 15 seconds fast memory cache for instantaneous re-renders

    if (!bypassCache && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      console.log(`[PublicLink Perf] Student portal cache hit for token in ${(performance.now() - t0).toFixed(1)}ms`);
      return cached.data;
    }

    // 1. Try Express backend server endpoint first (ultra-fast container response)
    try {
      const serverRes = await request<any>(`/api/portal/${encodeURIComponent(cleanToken)}`);
      if (serverRes && serverRes.student) {
        this._portalCache.set(cleanToken, { data: serverRes, timestamp: Date.now() });
        console.log(`[PublicLink Perf] Student portal loaded from server in ${(performance.now() - t0).toFixed(1)}ms`);
        return serverRes;
      }
    } catch (serverErr) {
      console.warn('Server portal endpoint notice:', serverErr);
    }

    // 2. Try Firestore lookup with an aggressive 1500ms timeout race (won't hang if offline)
    try {
      const firestoreTimeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
      const firestorePortal = await Promise.race([
        loadStudentPortalDataFromFirestore(cleanToken),
        firestoreTimeout,
      ]);
      if (firestorePortal && firestorePortal.student) {
        this._portalCache.set(cleanToken, { data: firestorePortal, timestamp: Date.now() });
        console.log(`[PublicLink Perf] Student portal loaded from Firestore in ${(performance.now() - t0).toFixed(1)}ms`);
        return firestorePortal;
      }
    } catch (e) {
      console.warn('Firestore student portal lookup notice:', e);
    }

    // 3. Fallback to client localStorage recovery (if tutor or student opened on same browser)
    try {
      const localPortal = this.recoverPortalFromLocalStorage(cleanToken);
      if (localPortal && localPortal.student) {
        this._portalCache.set(cleanToken, { data: localPortal, timestamp: Date.now() });
        // Asynchronously sync this student to server so other devices can access it immediately
        this.syncCloudData({ students: [localPortal.student] }).catch(() => {});
        console.log(`[PublicLink Perf] Student portal recovered from local cache in ${(performance.now() - t0).toFixed(1)}ms`);
        return localPortal;
      }
    } catch (locErr) {
      console.warn('Local storage portal recovery notice:', locErr);
    }

    throw new Error('Student portal not found or link has expired. Please contact your tutor.');
  },

  // -------------------------------------------------------------
  // PUBLIC PARENT PROGRESS REPORT
  // -------------------------------------------------------------
  _reportCache: new Map<string, { data: any; timestamp: number }>(),

  async fetchPublicProgressReport(token: string, bypassCache: boolean = false): Promise<any> {
    const t0 = performance.now();
    const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
    const cached = this._reportCache.get(cleanToken);
    const CACHE_TTL_MS = 15000;

    if (!bypassCache && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      console.log(`[PublicLink Perf] Progress report cache hit for token in ${(performance.now() - t0).toFixed(1)}ms`);
      return cached.data;
    }

    // 1. Try Express backend server endpoint first (ultra-fast container response)
    try {
      const serverRes = await request<any>(`/api/progress/${encodeURIComponent(cleanToken)}`);
      if (serverRes && serverRes.report) {
        this._reportCache.set(cleanToken, { data: serverRes, timestamp: Date.now() });
        console.log(`[PublicLink Perf] Progress report loaded from server in ${(performance.now() - t0).toFixed(1)}ms`);
        return serverRes;
      }
    } catch (serverErr) {
      console.warn('Server progress report endpoint notice:', serverErr);
    }

    // 2. Try Firestore lookup with an aggressive 1500ms timeout race
    try {
      const firestoreTimeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
      const firestoreReport = await Promise.race([
        loadPublicProgressReportFromFirestore(cleanToken),
        firestoreTimeout,
      ]);
      if (firestoreReport && firestoreReport.report) {
        this._reportCache.set(cleanToken, { data: firestoreReport, timestamp: Date.now() });
        console.log(`[PublicLink Perf] Progress report loaded from Firestore in ${(performance.now() - t0).toFixed(1)}ms`);
        return firestoreReport;
      }
    } catch (e) {
      console.warn('Firestore progress report lookup notice:', e);
    }

    // 3. Fallback to client localStorage recovery
    try {
      const localReport = this.recoverReportFromLocalStorage(cleanToken);
      if (localReport && localReport.report) {
        this._reportCache.set(cleanToken, { data: localReport, timestamp: Date.now() });
        this.syncCloudData({ progressReports: [localReport.report] }).catch(() => {});
        console.log(`[PublicLink Perf] Progress report recovered from local cache in ${(performance.now() - t0).toFixed(1)}ms`);
        return localReport;
      }
    } catch (locErr) {
      console.warn('Local storage report recovery notice:', locErr);
    }

    throw new Error('Progress report not found or link has expired. Please contact your tutor.');
  },

  async submitPortalProposal(token: string, payload: {
    proposedDate: string;
    proposedTime: string;
    duration: number;
    studentTimeZone: string;
    startUtc: string;
    endUtc: string;
    message?: string;
  }): Promise<{ message: string; proposal: any }> {
    // Invalidate portal cache for this token
    this._portalCache.delete(token);

    try {
      const now = new Date().toISOString();
      const proposalObj: ScheduleProposal = {
        id: `PROP-${Date.now()}`,
        studentId: '',
        proposedDate: payload.proposedDate,
        proposedTime: payload.proposedTime,
        duration: payload.duration,
        studentTimeZone: payload.studentTimeZone,
        tutorTimeZone: 'Asia/Manila',
        startUtc: payload.startUtc,
        endUtc: payload.endUtc,
        message: payload.message,
        status: 'Pending',
        createdAt: now,
        updatedAt: now,
      };
      await submitProposalFromPortalToFirestore(token, proposalObj);
    } catch (e) {
      console.warn('Firestore proposal notice:', e);
    }

    return request<{ message: string; proposal: any }>(`/api/portal/${token}/proposals`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async requestPortalLessonCancellation(token: string, lessonId: string, reason?: string): Promise<{ message: string; lesson: any }> {
    // Invalidate portal cache for this token
    this._portalCache.delete(token);

    try {
      await requestCancelLessonFromPortalInFirestore(token, lessonId, reason || 'Cancellation requested via portal');
    } catch (e) {
      console.warn('Firestore cancellation notice:', e);
    }

    return request<{ message: string; lesson: any }>(`/api/portal/${token}/lessons/${lessonId}/request-cancellation`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};
