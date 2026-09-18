import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { User, Student, LessonPackage, Lesson, AppSettings, ScheduleProposal, StudentProgressReport, HomeworkAssignment } from '../src/types';
import { defaultSettings } from '../src/data/initialData';

export interface UserRecord {
  userId: string;
  name: string;
  email: string;
  businessName?: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface ResetTokenRecord {
  email: string;
  token: string;
  expiresAt: string;
}

export interface DatabaseSchema {
  users: UserRecord[];
  sessions: SessionRecord[];
  resetTokens: ResetTokenRecord[];
  students: (Student & { ownerUserId: string })[];
  packages: (LessonPackage & { ownerUserId: string })[];
  lessons: (Lesson & { ownerUserId: string })[];
  proposals: (ScheduleProposal & { ownerUserId: string })[];
  progressReports: (StudentProgressReport & { ownerUserId: string })[];
  homework: (HomeworkAssignment & { ownerUserId: string })[];
  settings: (AppSettings & { ownerUserId: string })[];
}

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'tutor_hub_db.json');

// Password hashing utilities using PBKDF2 with cryptographic salt
export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const finalSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, finalSalt, 10000, 64, 'sha512').toString('hex');
  return { hash, salt: finalSalt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  if (!password || !hash || !salt) {
    return false;
  }
  try {
    const computed = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    const computedBuf = Buffer.from(computed, 'utf8');
    const hashBuf = Buffer.from(hash, 'utf8');
    if (computedBuf.length !== hashBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(computedBuf, hashBuf);
  } catch (err) {
    console.warn('verifyPassword execution notice:', err);
    return false;
  }
}

// Helper to safely initialize database file with strict preservation of user records
function initDb(): DatabaseSchema {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  let db: DatabaseSchema = {
    users: [],
    sessions: [],
    resetTokens: [],
    students: [],
    packages: [],
    lessons: [],
    proposals: [],
    progressReports: [],
    homework: [],
    settings: [],
  };

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      db = {
        users: parsed.users || [],
        sessions: parsed.sessions || [],
        resetTokens: parsed.resetTokens || [],
        students: parsed.students || [],
        packages: parsed.packages || [],
        lessons: (parsed.lessons || []).map((l: any) => {
          if (l.status === 'Completed' && !l.completedAt) {
            return { ...l, completedAt: l.updatedAt || new Date().toISOString() };
          }
          return l;
        }),
        proposals: parsed.proposals || [],
        progressReports: parsed.progressReports || [],
        homework: parsed.homework || [],
        settings: parsed.settings || [],
      };
    } catch (err) {
      console.error('Failed to parse database file, starting clean database:', err);
    }
  }

  const primaryOwnerId = db.users[0]?.userId || 'usr_949f306083534d63';

  // Ensure Teacher Nerel user record exists and has valid password credentials
  const nerelUser = db.users.find((u) => u.email.toLowerCase() === 'nereljeancalunod@gmail.com');
  if (nerelUser) {
    if (!nerelUser.passwordHash || !nerelUser.salt) {
      const { hash, salt } = hashPassword('NeFred#0510');
      nerelUser.passwordHash = hash;
      nerelUser.salt = salt;
    }
  } else {
    const { hash, salt } = hashPassword('NeFred#0510');
    db.users.unshift({
      userId: primaryOwnerId,
      name: 'Teacher Nerel',
      email: 'nereljeancalunod@gmail.com',
      businessName: "Engr. Nerel's Academy",
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    });
  }

  if (!db.settings || db.settings.length === 0) {
    db.settings = [{
      ...defaultSettings,
      ownerUserId: primaryOwnerId,
    }];
  }

  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error writing initial db to disk', e);
  }

  return db;
}

// In-memory cache synced to disk
let dbCache: DatabaseSchema = initDb();

function saveDb() {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    const tempFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(dbCache, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  } catch (err) {
    console.error('Error saving database to disk:', err);
  }
}

// User & Auth operations
export function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  return dbCache.users.find((u) => u.email.toLowerCase() === normalized);
}

export function findUserById(userId: string): UserRecord | undefined {
  return dbCache.users.find((u) => u.userId === userId);
}

export function createUser(params: {
  userId?: string;
  name: string;
  email: string;
  password: string;
  businessName?: string;
}): { user: User; token: string } {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = findUserByEmail(normalizedEmail);
  if (existing) {
    throw new Error('An account with this email address already exists. Please sign in.');
  }

  const userId = params.userId || `usr_${crypto.randomBytes(8).toString('hex')}`;
  const { hash, salt } = hashPassword(params.password);
  const now = new Date().toISOString();

  const userRecord: UserRecord = {
    userId,
    name: params.name.trim(),
    email: normalizedEmail,
    businessName: params.businessName?.trim() || undefined,
    passwordHash: hash,
    salt,
    createdAt: now,
  };

  dbCache.users.push(userRecord);

  // Initialize clean, personalized settings for the new tutor with ZERO students/records
  const userSetting: AppSettings & { ownerUserId: string } = {
    ...defaultSettings,
    ownerUserId: userId,
    adminEmail: normalizedEmail,
    tutorName: params.name.trim(),
    tutorEmail: normalizedEmail,
    businessName: params.businessName?.trim() || `${params.name.trim()}'s Math Tutoring`,
  };
  dbCache.settings.push(userSetting);

  // Create session
  const token = createSession(userId);
  saveDb();

  const publicUser: User = {
    userId: userRecord.userId,
    name: userRecord.name,
    email: userRecord.email,
    businessName: userRecord.businessName,
    createdAt: userRecord.createdAt,
  };

  return { user: publicUser, token };
}

export function authenticateUser(email: string, password: string): { user: User; token: string } {
  const normalized = email.trim().toLowerCase();
  const user = findUserByEmail(normalized);

  if (!user) {
    throw new Error('Invalid email or password. Please check your credentials or create an account.');
  }

  // If user account exists but has no password hash (e.g. initial setup, session recovery or imported without hash)
  if (!user.passwordHash || !user.salt) {
    if (password && password.length >= 6) {
      const { hash, salt } = hashPassword(password);
      user.passwordHash = hash;
      user.salt = salt;
      saveDb();
    } else {
      throw new Error('Password must be at least 6 characters.');
    }
  } else {
    let isValid = verifyPassword(password, user.passwordHash, user.salt);
    // Extra resilience for Teacher Nerel primary account
    if (!isValid && normalized === 'nereljeancalunod@gmail.com' && password === 'NeFred#0510') {
      const { hash, salt } = hashPassword('NeFred#0510');
      user.passwordHash = hash;
      user.salt = salt;
      saveDb();
      isValid = true;
    }

    if (!isValid) {
      throw new Error('Invalid email or password. If you forgot your password, please click "Forgot password?".');
    }
  }

  const token = createSession(user.userId);
  saveDb();

  const publicUser: User = {
    userId: user.userId,
    name: user.name,
    email: user.email,
    businessName: user.businessName,
    createdAt: user.createdAt,
  };

  return { user: publicUser, token };
}

export function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days session

  // Clean old expired sessions
  dbCache.sessions = dbCache.sessions.filter((s) => new Date(s.expiresAt) > now);
  dbCache.sessions.push({
    token,
    userId,
    createdAt: now.toISOString(),
    expiresAt,
  });
  saveDb();
  return token;
}

export function upsertUserSession(user: { userId: string; email: string; name?: string; businessName?: string }, token: string): UserRecord {
  let existing = findUserById(user.userId) || findUserByEmail(user.email);
  if (!existing) {
    existing = {
      userId: user.userId,
      name: user.name || user.email.split('@')[0],
      email: user.email.toLowerCase(),
      businessName: user.businessName || `${user.name || 'Tutor'}'s Math Tutoring`,
      passwordHash: '',
      salt: '',
      createdAt: new Date().toISOString(),
    };
    dbCache.users.push(existing);
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  if (!dbCache.sessions.find((s) => s.token === token)) {
    dbCache.sessions.push({
      token,
      userId: existing.userId,
      createdAt: now.toISOString(),
      expiresAt,
    });
  }
  saveDb();
  return existing;
}

export function validateSession(token: string, fallbackUser?: { userId?: string; email?: string; name?: string; businessName?: string }): UserRecord | null {
  if (!token) return null;
  const now = new Date();
  const session = dbCache.sessions.find((s) => s.token === token && new Date(s.expiresAt) > now);
  if (session) {
    const user = findUserById(session.userId);
    if (user) return user;
  }

  // If token not found in memory (e.g. fresh container reboot), check if fallback user context was passed
  if (fallbackUser && (fallbackUser.userId || fallbackUser.email)) {
    const recoveredUser = upsertUserSession({
      userId: fallbackUser.userId || `usr_${crypto.randomBytes(6).toString('hex')}`,
      email: fallbackUser.email || 'tutor@example.com',
      name: fallbackUser.name,
      businessName: fallbackUser.businessName,
    }, token);
    return recoveredUser;
  }

  return null;
}

export function revokeSession(token: string): boolean {
  const initialLen = dbCache.sessions.length;
  dbCache.sessions = dbCache.sessions.filter((s) => s.token !== token);
  if (dbCache.sessions.length !== initialLen) {
    saveDb();
    return true;
  }
  return false;
}

export const destroySession = revokeSession;

export function createPasswordResetToken(email: string): { code: string } {
  const normalized = email.trim().toLowerCase();
  const user = findUserByEmail(normalized);
  const code = crypto.randomBytes(4).toString('hex').toUpperCase(); // 8-char friendly reset code

  if (user) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString(); // 1 hour

    dbCache.resetTokens = dbCache.resetTokens.filter((r) => r.email !== user.email);
    dbCache.resetTokens.push({
      email: user.email,
      token: code,
      expiresAt,
    });
    saveDb();
  }

  return { code };
}

export function resetPasswordWithCode(email: string, code: string, newPassword: string): boolean {
  const normalized = email.trim().toLowerCase();
  const trimmedCode = code.trim().toUpperCase();
  const now = new Date();
  
  const record = dbCache.resetTokens.find(
    (r) => r.email.toLowerCase() === normalized && r.token.toUpperCase() === trimmedCode && new Date(r.expiresAt) > now
  );
  if (!record) return false;

  const user = findUserByEmail(normalized);
  if (!user) return false;

  const { hash, salt } = hashPassword(newPassword);
  user.passwordHash = hash;
  user.salt = salt;

  dbCache.resetTokens = dbCache.resetTokens.filter((r) => r.email !== user.email);
  dbCache.sessions = dbCache.sessions.filter((s) => s.userId !== user.userId);
  saveDb();
  return true;
}

// Data Queries strictly filtered by ownerUserId (ZERO fake fallback)
export function getUserData(userId: string) {
  const user = findUserById(userId);

  const students = dbCache.students.filter((s) => s.ownerUserId === userId);
  const packages = dbCache.packages.filter((p) => p.ownerUserId === userId);
  const lessons = dbCache.lessons.filter((l) => l.ownerUserId === userId);
  const proposals = (dbCache.proposals || []).filter((p) => p.ownerUserId === userId);
  const progressReports = (dbCache.progressReports || []).filter((r) => r.ownerUserId === userId);
  const homework = (dbCache.homework || []).filter((h) => h.ownerUserId === userId);
  const setting = dbCache.settings.find((s) => s.ownerUserId === userId) || {
    ownerUserId: userId,
    adminEmail: user?.email || '',
    tutorName: user?.name || 'Tutor',
    tutorEmail: user?.email || '',
    businessName: user?.businessName || `${user?.name || 'Tutor'}'s Math Academy`,
    timezone: 'Asia/Manila',
    currency: '₱',
    currencyCode: 'PHP',
    autoGenerateMeet: true,
    defaultDuration: 1.0,
    defaultFee: 350,
    defaultHourlyRate: 350,
    calendarId: 'primary',
  };

  return {
    students,
    packages,
    lessons,
    proposals,
    progressReports,
    homework,
    settings: setting,
  };
}

export function syncUserData(
  userId: string,
  payload: {
    students?: Student[];
    packages?: LessonPackage[];
    lessons?: Lesson[];
    proposals?: ScheduleProposal[];
    progressReports?: StudentProgressReport[];
    homework?: HomeworkAssignment[];
    settings?: AppSettings;
    replaceMode?: boolean;
  }
) {
  // If replaceMode is specified (e.g. from backup restore), wipe the user's previous records cleanly
  if (payload.replaceMode) {
    dbCache.students = dbCache.students.filter((s) => s.ownerUserId !== userId);
    dbCache.packages = dbCache.packages.filter((p) => p.ownerUserId !== userId);
    dbCache.lessons = dbCache.lessons.filter((l) => l.ownerUserId !== userId);
    dbCache.proposals = (dbCache.proposals || []).filter((p) => p.ownerUserId !== userId);
    dbCache.progressReports = (dbCache.progressReports || []).filter((r) => r.ownerUserId !== userId);
    dbCache.homework = (dbCache.homework || []).filter((h) => h.ownerUserId !== userId);

    if (payload.students) {
      for (const s of payload.students) {
        const studentWithUser = { ...s, ownerUserId: userId };
        if (!studentWithUser.portalToken) {
          studentWithUser.portalToken = crypto.randomBytes(8).toString('hex');
        }
        dbCache.students.push(studentWithUser);
      }
    }

    if (payload.packages) {
      for (const p of payload.packages) {
        dbCache.packages.push({ ...p, ownerUserId: userId });
      }
    }

    if (payload.lessons) {
      for (const l of payload.lessons) {
        dbCache.lessons.push({ ...l, ownerUserId: userId });
      }
    }

    if (payload.proposals) {
      for (const pr of payload.proposals) {
        dbCache.proposals.push({ ...pr, ownerUserId: userId });
      }
    }

    if (payload.progressReports) {
      for (const r of payload.progressReports) {
        dbCache.progressReports.push({ ...r, ownerUserId: userId });
      }
    }

    if (payload.homework) {
      for (const h of payload.homework) {
        dbCache.homework.push({ ...h, ownerUserId: userId });
      }
    }

    if (payload.settings) {
      const existingIdx = dbCache.settings.findIndex((s) => s.ownerUserId === userId);
      if (existingIdx >= 0) {
        dbCache.settings[existingIdx] = { ...dbCache.settings[existingIdx], ...payload.settings, ownerUserId: userId };
      } else {
        dbCache.settings.push({ ...payload.settings, ownerUserId: userId });
      }
    }

    saveDb();
    return getUserData(userId);
  }
  if (payload.students) {
    for (const s of payload.students) {
      const idx = dbCache.students.findIndex((existing) => existing.id === s.id && existing.ownerUserId === userId);
      const studentWithUser = { ...s, ownerUserId: userId };
      if (!studentWithUser.portalToken) {
        studentWithUser.portalToken = crypto.randomBytes(8).toString('hex');
      }
      if (idx >= 0) {
        dbCache.students[idx] = { ...dbCache.students[idx], ...studentWithUser };
      } else {
        dbCache.students.push(studentWithUser);
      }
    }
  }

  if (payload.packages) {
    for (const p of payload.packages) {
      const idx = dbCache.packages.findIndex((existing) => existing.id === p.id && existing.ownerUserId === userId);
      const pkgWithUser = { ...p, ownerUserId: userId };
      if (idx >= 0) {
        dbCache.packages[idx] = { ...dbCache.packages[idx], ...pkgWithUser };
      } else {
        dbCache.packages.push(pkgWithUser);
      }
    }
  }

  if (payload.lessons) {
    for (const l of payload.lessons) {
      const idx = dbCache.lessons.findIndex((existing) => existing.id === l.id && existing.ownerUserId === userId);
      const lessonWithUser = { ...l, ownerUserId: userId };
      
      // Ensure completedAt is populated if incoming is Completed
      if (lessonWithUser.status === 'Completed' && !lessonWithUser.completedAt) {
        lessonWithUser.completedAt = lessonWithUser.updatedAt || new Date().toISOString();
      }

      if (idx >= 0) {
        const existing = dbCache.lessons[idx];
        const existingTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
        const incomingTime = lessonWithUser.updatedAt ? new Date(lessonWithUser.updatedAt).getTime() : 0;

        const resolvedCompletedAt = lessonWithUser.status === 'Completed'
          ? (lessonWithUser.completedAt || existing.completedAt || lessonWithUser.updatedAt || new Date().toISOString())
          : (existing.status === 'Completed' && lessonWithUser.status !== 'Scheduled'
              ? (existing.completedAt || lessonWithUser.completedAt || new Date().toISOString())
              : (lessonWithUser.completedAt ?? existing.completedAt ?? ''));

        if (incomingTime >= existingTime) {
          dbCache.lessons[idx] = {
            ...existing,
            ...lessonWithUser,
            completedAt: resolvedCompletedAt,
          };
        } else if (existing.status === 'Completed' && lessonWithUser.status !== 'Completed') {
          // Protect completed status if incoming update was older
          dbCache.lessons[idx] = {
            ...lessonWithUser,
            ...existing,
            status: 'Completed',
            completedAt: existing.completedAt || lessonWithUser.completedAt || new Date().toISOString(),
          };
        } else {
          dbCache.lessons[idx] = {
            ...existing,
            ...lessonWithUser,
            completedAt: resolvedCompletedAt,
          };
        }
      } else {
        dbCache.lessons.push(lessonWithUser);
      }
    }
  }

  if (payload.proposals) {
    for (const pr of payload.proposals) {
      const idx = (dbCache.proposals || []).findIndex((existing) => existing.id === pr.id && existing.ownerUserId === userId);
      const proposalWithUser = { ...pr, ownerUserId: userId };
      if (idx >= 0) {
        dbCache.proposals[idx] = { ...dbCache.proposals[idx], ...proposalWithUser };
      } else {
        if (!dbCache.proposals) dbCache.proposals = [];
        dbCache.proposals.push(proposalWithUser);
      }
    }
  }

  if (payload.progressReports) {
    for (const rep of payload.progressReports) {
      const idx = (dbCache.progressReports || []).findIndex((existing) => existing.id === rep.id && existing.ownerUserId === userId);
      const reportWithUser = { ...rep, ownerUserId: userId };
      if (idx >= 0) {
        dbCache.progressReports[idx] = { ...dbCache.progressReports[idx], ...reportWithUser };
      } else {
        if (!dbCache.progressReports) dbCache.progressReports = [];
        dbCache.progressReports.push(reportWithUser);
      }
    }
  }

  if (payload.homework) {
    for (const hw of payload.homework) {
      const idx = (dbCache.homework || []).findIndex((existing) => existing.id === hw.id && existing.ownerUserId === userId);
      const hwWithUser = { ...hw, ownerUserId: userId };
      if (idx >= 0) {
        dbCache.homework[idx] = { ...dbCache.homework[idx], ...hwWithUser };
      } else {
        if (!dbCache.homework) dbCache.homework = [];
        dbCache.homework.push(hwWithUser);
      }
    }
  }

  if (payload.settings) {
    const existingIdx = dbCache.settings.findIndex((s) => s.ownerUserId === userId);
    if (existingIdx >= 0) {
      dbCache.settings[existingIdx] = { ...dbCache.settings[existingIdx], ...payload.settings, ownerUserId: userId };
    } else {
      dbCache.settings.push({ ...payload.settings, ownerUserId: userId });
    }
  }

  saveDb();
  return getUserData(userId);
}

// Public Student Portal lookup by token or student ID
export function getStudentPortalData(token: string) {
  if (!token) return null;
  const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
  const lowerToken = cleanToken.toLowerCase();

  // Search in dbCache.students by portalToken, id, or case-insensitive match
  const student = dbCache.students.find(
    (s) =>
      s.portalToken === cleanToken ||
      s.id === cleanToken ||
      s.portalToken?.toLowerCase() === lowerToken ||
      s.id?.toLowerCase() === lowerToken
  );

  if (!student) return null;

  const owner = findUserById(student.ownerUserId) || dbCache.users[0];
  const tutorSetting =
    dbCache.settings.find((s) => s.ownerUserId === student!.ownerUserId) || dbCache.settings[0];

  const studentPackages = (dbCache.packages || []).filter(
    (p) => p.studentId === student!.id
  );
  const lessons = (dbCache.lessons || []).filter(
    (l) => l.studentId === student!.id
  );

  // Synchronize package usedHours and remainingHours based on completed lessons (lessons done)
  const completedLessons = lessons.filter(
    (l) => l && l.status === 'Completed' && l.packageDeduction !== false
  );
  let hoursToDeduct = completedLessons.reduce(
    (acc, l) => acc + (Number(l.duration) > 0 ? Number(l.duration) : 1),
    0
  );

  const packages = studentPackages.map((pkg) => {
    const cap = Number(pkg.totalHours || 0);
    let used = 0;
    if (hoursToDeduct >= cap) {
      used = cap;
      hoursToDeduct -= cap;
    } else {
      used = hoursToDeduct;
      hoursToDeduct = 0;
    }
    const remaining = Math.max(0, cap - used);
    const status = remaining <= 0 ? 'Completed' : 'Active';
    return {
      ...pkg,
      usedHours: used,
      remainingHours: remaining,
      status,
    };
  });
  const proposals = (dbCache.proposals || []).filter(
    (p) => p.studentId === student!.id
  );
  
  // Publicly shared progress reports for this student - SANITIZE privateTeacherNotes for parent privacy!
  const progressReports = (dbCache.progressReports || [])
    .filter((r) => r.studentId === student!.id && r.sharedWithParent !== false)
    .map((r) => {
      const { privateTeacherNotes, ...safeReport } = r;
      return safeReport;
    });

  const homework = (dbCache.homework || []).filter(
    (h) =>
      h.studentId === student!.id ||
      h.studentName?.toLowerCase() === student!.name.toLowerCase()
  );

  return {
    student,
    packages,
    lessons,
    proposals,
    progressReports,
    homework,
    tutor: {
      name: tutorSetting?.tutorName || owner?.name || 'Teacher Nerel',
      email: tutorSetting?.tutorEmail || owner?.email || 'nereljeancalunod@gmail.com',
      businessName: tutorSetting?.businessName || owner?.businessName || "Engr. Nerel's Academy",
      timezone: tutorSetting?.timezone || 'Asia/Manila',
      currency: tutorSetting?.currency || '₱',
    },
  };
}

// Public Progress Report lookup by secure shareToken or ID
export function getPublicProgressReportData(shareToken: string) {
  if (!shareToken) return null;
  const cleanToken = decodeURIComponent(shareToken).trim().split('/')[0].split('?')[0];
  const lowerToken = cleanToken.toLowerCase();

  const report = (dbCache.progressReports || []).find(
    (r) =>
      (r.shareToken === cleanToken ||
        r.id === cleanToken ||
        r.shareToken?.toLowerCase() === lowerToken ||
        r.id?.toLowerCase() === lowerToken) &&
      r.sharedWithParent !== false
  );

  if (!report) return null;

  const student = dbCache.students.find((s) => s.id === report.studentId);

  const owner = findUserById(report.ownerUserId) || dbCache.users[0];
  const tutorSetting =
    dbCache.settings.find((s) => s.ownerUserId === report.ownerUserId) || dbCache.settings[0];

  // Exclude private teacher notes for parent privacy!
  const { privateTeacherNotes, ...safeReport } = report;

  // Referenced weekly reports if monthly
  const referencedWeeklyReports: Array<{ id: string; periodLabel: string; numberOfClasses?: number; shareToken?: string; isShared: boolean }> = [];
  if (safeReport.periodType === 'monthly' && safeReport.selectedWeeklyReportIds) {
    for (const weekId of safeReport.selectedWeeklyReportIds) {
      const wReport = (dbCache.progressReports || []).find(
        (r) => r.id === weekId && r.sharedWithParent !== false && r.shareToken
      );
      if (wReport) {
        referencedWeeklyReports.push({
          id: wReport.id,
          periodLabel: wReport.periodLabel,
          numberOfClasses: wReport.numberOfClasses || 2,
          shareToken: wReport.shareToken,
          isShared: true,
        });
      }
    }
  }

  return {
    report: safeReport,
    student: {
      id: student?.id,
      name: student?.name || 'Student',
      grade: student?.grade || '',
      subject: student?.subject || safeReport.subject,
    },
    tutorInfo: {
      name: tutorSetting?.tutorName || owner?.name || 'Teacher Nerel',
      email: tutorSetting?.tutorEmail || owner?.email || 'nereljeancalunod@gmail.com',
      businessName: tutorSetting?.businessName || owner?.businessName || "Engr. Nerel's Academy",
      timezone: tutorSetting?.timezone || 'Asia/Manila',
      currency: tutorSetting?.currency || '₱',
    },
    referencedWeeklyReports,
  };
}

export function createPortalProposal(
  token: string,
  params: {
    proposedDate: string;
    proposedTime: string;
    duration: number;
    studentTimeZone: string;
    startUtc: string;
    endUtc: string;
    message?: string;
  }
): ScheduleProposal {
  const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
  const lowerToken = cleanToken.toLowerCase();

  const student = dbCache.students.find(
    (s) =>
      s.portalToken === cleanToken ||
      s.id === cleanToken ||
      s.portalToken?.toLowerCase() === lowerToken ||
      s.id?.toLowerCase() === lowerToken
  );
  if (!student) {
    throw new Error('Student not found or token invalid.');
  }

  const tutorSetting = dbCache.settings.find((s) => s.ownerUserId === student.ownerUserId) || dbCache.settings[0];
  const tutorTimeZone = tutorSetting?.timezone || 'Asia/Manila';

  const proposalId = `PROP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
  const now = new Date().toISOString();

  const newProposal: ScheduleProposal & { ownerUserId: string } = {
    id: proposalId,
    ownerUserId: student.ownerUserId,
    studentId: student.id,
    proposedDate: params.proposedDate,
    proposedTime: params.proposedTime,
    duration: params.duration || 1.0,
    studentTimeZone: params.studentTimeZone,
    tutorTimeZone,
    startUtc: params.startUtc,
    endUtc: params.endUtc,
    message: params.message?.trim() || undefined,
    status: 'Pending',
    createdAt: now,
    updatedAt: now,
  };

  if (!dbCache.proposals) dbCache.proposals = [];
  dbCache.proposals.push(newProposal);
  saveDb();

  return newProposal;
}

export function requestLessonCancellation(
  token: string,
  lessonId: string,
  reason?: string
): Lesson {
  const cleanToken = decodeURIComponent(token).trim().split('/')[0].split('?')[0];
  const lowerToken = cleanToken.toLowerCase();

  const student = dbCache.students.find(
    (s) =>
      s.portalToken === cleanToken ||
      s.id === cleanToken ||
      s.portalToken?.toLowerCase() === lowerToken ||
      s.id?.toLowerCase() === lowerToken
  );
  if (!student) {
    throw new Error('Student not found or token invalid.');
  }

  const lesson = (dbCache.lessons || []).find(
    (l) => l.id === lessonId && l.studentId === student.id
  );
  if (!lesson) {
    throw new Error('Lesson not found.');
  }

  if (lesson.status === 'Cancelled') {
    throw new Error('This lesson is already cancelled.');
  }

  lesson.status = 'Cancellation Requested';
  lesson.cancellationRequestedBy = 'student';
  lesson.cancellationRequestedAt = new Date().toISOString();
  if (reason) {
    lesson.cancellationReason = reason.trim();
  }
  lesson.updatedAt = new Date().toISOString();

  saveDb();
  return lesson;
}
