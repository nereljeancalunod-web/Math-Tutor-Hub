import React, { useState, useEffect, useMemo } from 'react';
import { 
  Video, 
  Calendar as CalendarIcon, 
  Clock, 
  CheckCircle2, 
  Hourglass, 
  Copy, 
  Check, 
  ExternalLink, 
  Sparkles, 
  ShieldCheck, 
  AlertCircle,
  ArrowLeft,
  Globe,
  PlusCircle,
  X,
  AlertTriangle,
  ChevronRight,
  Send,
  Info,
  MapPin,
  TrendingUp,
  BookOpen
} from 'lucide-react';
import { Student, LessonPackage, Lesson, AppSettings, ScheduleProposal, StudentProgressReport } from '../types';
import { formatDateDisplay, formatTime12h, formatEndTime, formatShortDate } from '../utils/calendar';
import { 
  getUserTimeZone, 
  COMMON_TIMEZONES, 
  formatUtcInTimeZone, 
  zonedTimeToUtc, 
  utcToZoned, 
  getTimeZoneLabel,
  getTimeZoneFriendlyName
} from '../utils/timezone';
import { formatStudentLocation } from '../utils/locations';
import { StudentProgressPortalSection } from './StudentProgressPortalSection';

interface StudentPortalProps {
  students?: Student[];
  packages?: LessonPackage[];
  lessons?: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  settings: AppSettings;
  activeStudentId: string;
  onSelectStudent: (id: string) => void;
  onReturnToAdmin: () => void;
  onSubmitProposal?: (proposal: {
    studentId: string;
    proposedDate: string;
    proposedTime: string;
    duration: number;
    studentTimeZone: string;
    tutorTimeZone: string;
    startUtc: string;
    endUtc: string;
    message?: string;
  }) => Promise<void> | void;
  onRequestCancellation?: (lessonId: string, reason?: string) => Promise<void> | void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  students = [],
  packages = [],
  lessons = [],
  proposals = [],
  progressReports = [],
  settings,
  activeStudentId,
  onSelectStudent,
  onReturnToAdmin,
  onSubmitProposal,
  onRequestCancellation,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSimulatingInvalidToken, setIsSimulatingInvalidToken] = useState(false);
  const [portalTab, setPortalTab] = useState<'lessons' | 'progress'>('lessons');

  const safeStudents = students || [];
  const safePackages = packages || [];
  const safeLessons = lessons || [];
  const safeProposals = proposals || [];
  const safeProgressReports = progressReports || [];

  const student = safeStudents.find((s) => s && s.id === activeStudentId);

  // Time zone management
  const tutorTimeZone = settings.timezone || 'Asia/Manila';
  const [studentTimeZone, setStudentTimeZone] = useState<string>(() => {
    return student?.timeZone || getUserTimeZone();
  });

  useEffect(() => {
    if (student?.timeZone) {
      setStudentTimeZone(student.timeZone);
    }
  }, [student?.id, student?.timeZone]);

  // Modals
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isProposeModalOpen, setIsProposeModalOpen] = useState(false);
  const [cancelLessonTarget, setCancelLessonTarget] = useState<Lesson | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);

  // Proposal form state
  const [proposeDate, setProposeDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [proposeTime, setProposeTime] = useState<string>('15:00');
  const [proposeDuration, setProposeDuration] = useState<number>(1.0);
  const [proposeMessage, setProposeMessage] = useState<string>('');
  const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);
  const [proposalSuccessMessage, setProposalSuccessMessage] = useState<string | null>(null);

  if (isSimulatingInvalidToken || !student) {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-white rounded-3xl border border-slate-200 shadow-xl text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Portal Link Inactive or Revoked</h2>
        <p className="text-sm text-slate-600">
          This student link is no longer valid. If you are a student, please contact your Math tutor for your updated private portal link.
        </p>
        <div className="pt-4 border-t border-slate-100 flex justify-center gap-3">
          <button
            onClick={() => setIsSimulatingInvalidToken(false)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-4 py-2 rounded-xl"
          >
            Reset Simulator
          </button>
          <button
            onClick={onReturnToAdmin}
            className="text-xs font-bold text-white bg-slate-900 px-4 py-2 rounded-xl"
          >
            Return to Admin
          </button>
        </div>
      </div>
    );
  }

  // Student specific packages and lessons
  const studentPackages = safePackages.filter((p) => p && p.studentId === student.id);
  const studentLessons = safeLessons.filter((l) => l && l.studentId === student.id);
  const studentProposals = safeProposals.filter((p) => p && p.studentId === student.id);

  // Total purchased hours across all bought packages for this student
  const totalPurchased = studentPackages.reduce((acc, p) => acc + Number(p.totalHours || 0), 0);

  // Lessons done: only Completed lessons
  const completedLessons = studentLessons.filter(
    (l) => l && l.status === 'Completed' && l.packageDeduction !== false
  );
  const completedCount = completedLessons.length;
  const completedHours = completedLessons.reduce(
    (acc, l) => acc + (Number(l.duration) > 0 ? Number(l.duration) : 1),
    0
  );

  // Number of hours used reflects the number of lessons done!
  // Remaining hours is total bought packages minus number of lessons done.
  const totalUsed = completedHours;
  const remainingHours = Math.max(0, totalPurchased - totalUsed);

  // Active upcoming lessons (excludes Cancelled and Completed)
  const upcomingLessons = studentLessons
    .filter((l) => l && (l.status === 'Scheduled' || l.status === 'Cancellation Requested'))
    .sort((a, b) => {
      const aUtc = a.startUtc || `${a.date}T${a.startTime}`;
      const bUtc = b.startUtc || `${b.date}T${b.startTime}`;
      return aUtc.localeCompare(bUtc);
    });
  const upcomingHours = upcomingLessons.reduce(
    (acc, l) => acc + (Number(l.duration) > 0 ? Number(l.duration) : 1),
    0
  );

  const pastLessons = studentLessons
    .filter((l) => l && (l.status === 'Completed' || l.status === 'Cancelled'))
    .sort((a, b) => {
      const aUtc = a.startUtc || `${a.date}T${a.startTime}`;
      const bUtc = b.startUtc || `${b.date}T${b.startTime}`;
      return bUtc.localeCompare(aUtc);
    });

  const nextLesson = upcomingLessons[0];
  const otherUpcoming = upcomingLessons.slice(1);

  // Real-time calculation for proposal preview
  const proposalStartUtc = zonedTimeToUtc(proposeDate, proposeTime, studentTimeZone);
  const proposalEndUtc = new Date(new Date(proposalStartUtc).getTime() + Math.round(proposeDuration * 3600 * 1000)).toISOString();
  const tutorConverted = utcToZoned(proposalStartUtc, tutorTimeZone);

  const handleCopyPortalLink = () => {
    const url = `${window.location.origin}/student/${student.portalToken}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const handleProposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[StudentPortal.tsx] handleProposalSubmit triggered:', {
      studentId: student.id,
      proposeDate,
      proposeTime,
      proposeDuration,
      studentTimeZone,
      tutorTimeZone,
      startUtc: proposalStartUtc,
      endUtc: proposalEndUtc,
      message: proposeMessage.trim() || undefined,
    });
    setIsSubmittingProposal(true);
    try {
      if (onSubmitProposal) {
        await onSubmitProposal({
          studentId: student.id,
          proposedDate: proposeDate,
          proposedTime: proposeTime,
          duration: proposeDuration,
          studentTimeZone,
          tutorTimeZone,
          startUtc: proposalStartUtc,
          endUtc: proposalEndUtc,
          message: proposeMessage.trim() || undefined,
        });
      }
      console.log('[StudentPortal.tsx] proposal submitted successfully');
      setProposalSuccessMessage('Proposal submitted to tutor! You will see it under your active proposals below.');
      setIsProposeModalOpen(false);
      setProposeMessage('');
      setTimeout(() => setProposalSuccessMessage(null), 5000);
    } catch (err: any) {
      console.error('[StudentPortal.tsx] handleProposalSubmit error:', err);
      alert(err.message || 'Failed to submit schedule proposal.');
    } finally {
      setIsSubmittingProposal(false);
    }
  };

  const handleConfirmCancelRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[StudentPortal.tsx] handleConfirmCancelRequest triggered for lessonId:', cancelLessonTarget?.id, 'reason:', cancellationReason);
    if (!cancelLessonTarget) return;

    setIsSubmittingCancel(true);
    try {
      if (onRequestCancellation) {
        await onRequestCancellation(cancelLessonTarget.id, cancellationReason.trim() || undefined);
      }
      console.log('[StudentPortal.tsx] cancellation requested successfully');
      setCancelLessonTarget(null);
      setCancellationReason('');
    } catch (err: any) {
      console.error('[StudentPortal.tsx] handleConfirmCancelRequest error:', err);
      alert(err.message || 'Failed to request cancellation.');
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  // Helper to format lesson in student's local timezone
  const formatLessonInStudentTime = (lesson: Lesson) => {
    if (lesson.startUtc) {
      return formatUtcInTimeZone(lesson.startUtc, lesson.duration, studentTimeZone);
    }
    // Fallback if no startUtc: treat lesson.date & lesson.startTime as tutor timezone and convert
    const startUtc = zonedTimeToUtc(lesson.date, lesson.startTime, lesson.tutorTimeZone || tutorTimeZone);
    return formatUtcInTimeZone(startUtc, lesson.duration, studentTimeZone);
  };

  return (
    <div className="space-y-6 pb-16 font-sans">
      {/* Tutor Admin Preview Bar */}
      <div className="bg-slate-900 text-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-white block">Student Portal Preview Mode</span>
            <span className="text-[11px] text-slate-400">
              Private link: <span className="font-mono text-indigo-300">/student/{student.portalToken.substring(0, 10)}...</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={activeStudentId}
            onChange={(e) => onSelectStudent(e.target.value)}
            className="bg-slate-800 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 border border-slate-700 focus:outline-none"
          >
            {safeStudents.filter((s) => s && s.status === 'Active').map((s) => (
              <option key={s.id} value={s.id}>
                Student: {s.name} ({s.grade})
              </option>
            ))}
          </select>

          <button
            onClick={handleCopyPortalLink}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Copied Link' : 'Copy Student Link'}</span>
          </button>

          <button
            onClick={onReturnToAdmin}
            className="text-xs text-slate-400 hover:text-white px-2 py-1.5 transition-colors flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Admin</span>
          </button>
        </div>
      </div>

      {/* STUDENT VIEW CONTAINER */}
      <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200/90 shadow-lg overflow-hidden">
        
        {/* Top Header */}
        <div className="bg-gradient-to-br from-indigo-700 via-indigo-600 to-blue-600 px-6 sm:px-8 py-8 text-white text-center relative">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-bold tracking-wide uppercase mb-3 backdrop-blur-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Private Math Tutoring Portal</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            WELCOME, {student.name.toUpperCase()}! 👋
          </h1>
          <p className="text-indigo-100 text-sm font-medium mt-1">
            Your Math Lessons • {student.grade} • {student.subject}
          </p>

          {/* Automatic Location & Time Zone Badge */}
          <div className="mt-5 inline-flex flex-col sm:flex-row items-center justify-center gap-2 bg-black/25 backdrop-blur-md px-4 py-2.5 rounded-2xl text-xs border border-white/15">
            <div className="flex items-center gap-1.5 text-white font-bold">
              <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{formatStudentLocation(student.country, student.city)}</span>
            </div>
            <span className="hidden sm:inline text-white/40">•</span>
            <div className="flex items-center gap-1.5 text-indigo-100 text-[11px]">
              <Globe className="w-3 h-3 text-indigo-300 shrink-0" />
              <span>Local Time: <strong className="text-white font-mono">{studentTimeZone}</strong> ({getTimeZoneFriendlyName(studentTimeZone)})</span>
            </div>
          </div>
        </div>

        {/* Quick Action Navigation Bar */}
        <div className="bg-indigo-50/70 border-b border-indigo-100 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-indigo-900 font-semibold flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Tutor in Manila: <strong>{getTimeZoneLabel(tutorTimeZone)}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-student-see-schedule"
              onClick={() => setIsScheduleModalOpen(true)}
              className="bg-white hover:bg-indigo-100/60 text-indigo-700 border border-indigo-200 font-bold text-xs px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-indigo-600" />
              <span>See Schedule with Tutor</span>
            </button>

            <button
              id="btn-student-propose-schedule"
              onClick={() => setIsProposeModalOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-98"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Propose a Schedule</span>
            </button>
          </div>
        </div>

        {/* Portal Tabs Bar */}
        <div className="bg-white border-b border-slate-200 px-6 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPortalTab('lessons')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              portalTab === 'lessons'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CalendarIcon className="w-4 h-4" />
            <span>Lessons & Schedule</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalTab('progress')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              portalTab === 'progress'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Academic Progress & Reports</span>
            {safeProgressReports.filter((r) => r && r.studentId === student.id && r.sharedWithParent !== false).length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                portalTab === 'progress' ? 'bg-indigo-800 text-white' : 'bg-indigo-100 text-indigo-700'
              }`}>
                {safeProgressReports.filter((r) => r && r.studentId === student.id && r.sharedWithParent !== false).length}
              </span>
            )}
          </button>
        </div>

        {/* Success Alert Banner */}
        {proposalSuccessMessage && (
          <div className="m-6 mb-0 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{proposalSuccessMessage}</span>
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-8">
          
          {portalTab === 'progress' ? (
            <StudentProgressPortalSection
              student={student}
              reports={safeProgressReports}
              settings={settings}
            />
          ) : (
            <>
          {/* SECTION: PENDING / RECENT SCHEDULE PROPOSALS */}
          {studentProposals.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
                  YOUR SCHEDULE PROPOSALS
                </h2>
                <button
                  onClick={() => setIsProposeModalOpen(true)}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  <span>+ Propose New</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {studentProposals.map((prop) => {
                  const studentFormatted = prop.startUtc
                    ? formatUtcInTimeZone(prop.startUtc, prop.duration, studentTimeZone)
                    : { dateStr: prop.proposedDate, timeStr: formatTime12h(prop.proposedTime) };
                  const tutorFormatted = prop.startUtc
                    ? formatUtcInTimeZone(prop.startUtc, prop.duration, tutorTimeZone)
                    : null;

                  return (
                    <div
                      key={prop.id}
                      className={`p-4 rounded-2xl border text-xs space-y-2 ${
                        prop.status === 'Pending'
                          ? 'bg-amber-50/50 border-amber-200'
                          : prop.status === 'Accepted'
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                              prop.status === 'Pending'
                                ? 'bg-amber-100 text-amber-800'
                                : prop.status === 'Accepted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {prop.status}
                          </span>
                          <span className="font-bold text-slate-900">
                            {studentFormatted.dateStr} • {studentFormatted.timeStr}
                          </span>
                        </div>
                        <span className="text-slate-400 text-[11px]">{prop.duration} hr</span>
                      </div>

                      {/* Timezone conversion summary */}
                      <div className="bg-white/80 rounded-xl p-2.5 border border-slate-200/60 text-[11px] space-y-1 text-slate-600">
                        <div className="flex justify-between">
                          <span>Your local time:</span>
                          <strong className="text-slate-800">{studentFormatted.timeStr} ({getTimeZoneLabel(studentTimeZone)})</strong>
                        </div>
                        {tutorFormatted && (
                          <div className="flex justify-between">
                            <span>Tutor's time:</span>
                            <span className="text-slate-700">{tutorFormatted.timeStr} ({getTimeZoneLabel(tutorTimeZone)})</span>
                          </div>
                        )}
                      </div>

                      {prop.message && (
                        <p className="text-slate-600 italic text-[11px]">Note: "{prop.message}"</p>
                      )}

                      {prop.rejectionReason && (
                        <p className="text-rose-700 font-medium text-[11px]">
                          Tutor note: {prop.rejectionReason}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 1: NEXT LESSON (Hero Spotlight) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
                NEXT LESSON
              </h2>
              {nextLesson && (
                <span className="text-xs font-bold text-indigo-600 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Upcoming
                </span>
              )}
            </div>

            {nextLesson ? (
              (() => {
                const converted = formatLessonInStudentTime(nextLesson);
                return (
                  <div className="bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 rounded-2xl p-6 border-2 border-indigo-200/80 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-indigo-100/80">
                      <div>
                        <h3 className="text-xl font-extrabold text-slate-900">{nextLesson.title || 'Math Lesson'}</h3>
                        <p className="text-xs font-semibold text-indigo-700 mt-0.5">{student.subject}</p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {nextLesson.status === 'Cancellation Requested' && (
                          <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">
                            Cancellation Requested
                          </span>
                        )}
                        <span
                          className={`self-start sm:self-auto text-xs font-extrabold px-3 py-1 rounded-full ${
                            nextLesson.paymentStatus === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800'
                              : nextLesson.paymentStatus === 'PENDING'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          Payment: {nextLesson.paymentStatus}
                        </span>
                      </div>
                    </div>

                    {/* Date & Time details with local student timezone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="flex items-center gap-2.5 text-slate-700 font-medium">
                        <CalendarIcon className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div>
                          <span className="block font-bold text-slate-900">{converted.dateStr}</span>
                          <span className="text-[11px] text-slate-500">Your local date</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 text-slate-700 font-medium">
                        <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div>
                          <span className="block font-bold text-slate-900">{converted.timeStr} – {converted.endTimeStr}</span>
                          <span className="text-[11px] text-indigo-600 font-semibold">{getTimeZoneLabel(studentTimeZone)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center justify-between pt-1">
                      <span>Lesson fee: <strong>{settings.currency}{nextLesson.fee}</strong></span>
                      <span>Duration: <strong>{nextLesson.duration} hour(s)</strong></span>
                    </div>

                    {/* Prominent Google Meet button */}
                    {nextLesson.googleMeetUrl ? (
                      <div className="pt-2 space-y-2">
                        <a
                          id="btn-student-join-meet-hero"
                          href={nextLesson.googleMeetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-extrabold py-3.5 px-6 rounded-2xl flex items-center justify-center gap-2 shadow-md shadow-indigo-200 transition-all active:scale-98 text-base tracking-wide cursor-pointer"
                        >
                          <Video className="w-5 h-5" />
                          <span>JOIN GOOGLE MEET</span>
                        </a>
                      </div>
                    ) : (
                      <div className="text-center py-2 text-xs text-slate-500 italic bg-slate-50 rounded-xl">
                        Google Meet link will be generated before session.
                      </div>
                    )}

                    {/* Cancellation Action for Student */}
                    <div className="pt-2 border-t border-indigo-100/60 flex items-center justify-between text-xs">
                      {nextLesson.status === 'Cancellation Requested' ? (
                        <span className="text-amber-800 text-[11px] italic">
                          Cancellation request submitted to tutor. Awaiting tutor confirmation.
                        </span>
                      ) : (
                        <button
                          onClick={() => setCancelLessonTarget(nextLesson)}
                          className="text-rose-600 hover:text-rose-800 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Request Lesson Cancellation</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="text-center py-8 bg-slate-50 rounded-2xl border border-slate-200 text-sm text-slate-500 space-y-3">
                <p>No upcoming lessons scheduled at this moment.</p>
                <button
                  onClick={() => setIsProposeModalOpen(true)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Propose a Lesson Schedule</span>
                </button>
              </div>
            )}
          </div>

          {/* SECTION 2: YOUR PACKAGE BALANCE */}
          <div className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
              PACKAGE BALANCE
            </h2>

            <div className="bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 rounded-2xl p-6 border border-indigo-100 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-900/70 block">
                    Hours Remaining
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-4xl sm:text-5xl font-black text-indigo-700 tracking-tight">
                      {remainingHours}
                    </span>
                    <span className="text-sm font-bold text-slate-500">
                      {remainingHours === 1 ? 'hour available' : 'hours available'}
                    </span>
                  </div>
                </div>
                <div className="sm:text-right text-xs text-slate-500 space-y-1">
                  <div>
                    <span className="font-semibold text-slate-700">{totalPurchased} hrs</span> total purchased
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">{totalUsed} hrs</span> used ({completedCount} {completedCount === 1 ? 'lesson' : 'lessons'} completed)
                  </div>
                </div>
              </div>

              {/* Graphical Progress Meter */}
              <div className="space-y-1.5 pt-1">
                <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      remainingHours === 0 ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-500 to-emerald-500'
                    }`}
                    style={{
                      width: totalPurchased > 0 ? `${Math.min(100, Math.max(0, (remainingHours / totalPurchased) * 100))}%` : '0%',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>
                    Used: {totalUsed} {totalUsed === 1 ? 'hr' : 'hrs'}
                  </span>
                  <span className="text-emerald-700 font-extrabold">
                    {remainingHours} {remainingHours === 1 ? 'hr' : 'hrs'} remaining
                  </span>
                </div>
                {upcomingHours > 0 && (
                  <div className="text-[11px] text-slate-500 font-medium">
                    ℹ️ {upcomingLessons.length} upcoming {upcomingLessons.length === 1 ? 'lesson' : 'lessons'} scheduled ({upcomingHours} hrs booked)
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 3: OTHER UPCOMING LESSONS */}
          {otherUpcoming.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
                OTHER UPCOMING LESSONS
              </h2>

              <div className="space-y-2.5">
                {otherUpcoming.map((lesson) => {
                  const converted = formatLessonInStudentTime(lesson);
                  return (
                    <div
                      key={lesson.id}
                      className="bg-white rounded-xl p-4 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-indigo-700">
                            {converted.dateStr}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="text-xs font-semibold text-slate-800">
                            {converted.timeStr}
                          </span>
                          <span className="text-[10px] text-slate-400">({getTimeZoneLabel(studentTimeZone)})</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">{lesson.title || 'Math Lesson'}</h4>
                        <div className="text-xs text-slate-500 font-medium">
                          {settings.currency}{lesson.fee} — <span className="font-bold text-slate-700">{lesson.paymentStatus}</span>
                          {lesson.status === 'Cancellation Requested' && (
                            <span className="text-amber-700 font-bold ml-2">• Cancellation Requested</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        {lesson.status !== 'Cancellation Requested' && (
                          <button
                            onClick={() => setCancelLessonTarget(lesson)}
                            className="text-xs text-rose-600 hover:text-rose-800 font-semibold px-2 py-1 rounded hover:bg-rose-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        {lesson.googleMeetUrl && (
                          <a
                            href={lesson.googleMeetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs px-4 py-2 rounded-xl border border-indigo-200 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>Join</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 4: LESSON HISTORY */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
                LESSON HISTORY & COMPLETED LESSONS
              </h2>
              {pastLessons.filter((l) => l.status === 'Completed').length > 0 && (
                <span className="text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{pastLessons.filter((l) => l.status === 'Completed').length} Completed</span>
                </span>
              )}
            </div>

            {pastLessons.length > 0 ? (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/50">
                {pastLessons.map((lesson) => {
                  const converted = formatLessonInStudentTime(lesson);
                  return (
                    <div key={lesson.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{lesson.title || 'Math Lesson'}</div>
                        <div className="text-slate-500 mt-0.5">
                          {converted.dateStr} • {converted.timeStr} • {lesson.duration} hr • {settings.currency}{lesson.fee}
                        </div>
                        {lesson.status === 'Cancelled' && lesson.cancellationReason && (
                          <div className="text-rose-600 text-[11px] mt-0.5 italic">
                            Reason: {lesson.cancellationReason}
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                          lesson.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {lesson.status === 'Completed' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                        <span>{lesson.status}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-6 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-400">
                No past lessons on record yet.
              </div>
            )}
          </div>

          {/* Footer note */}
          <div className="pt-4 text-center border-t border-slate-100">
            <p className="text-xs text-slate-400">
              Need help or have questions? Contact your Math Tutor via email or messaging.
            </p>
          </div>
            </>
          )}

        </div>
      </div>

      {/* ================================================================= */}
      {/* MODAL 1: "SEE SCHEDULE WITH TUTOR" (Full Calendar & Dual Timezone) */}
      {/* ================================================================= */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-700 to-blue-700 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                  <CalendarIcon className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold">Schedule with Your Tutor</h3>
                  <p className="text-xs text-indigo-100">
                    Times converted to your local time zone: <strong>{getTimeZoneLabel(studentTimeZone)}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsScheduleModalOpen(false)}
                className="text-white/70 hover:text-white p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Timezone Selector Banner */}
            <div className="bg-indigo-50 border-b border-indigo-100 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-indigo-900">
                <Globe className="w-4 h-4 text-indigo-600" />
                <span>Viewing in: <strong>{studentTimeZone}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Change Timezone:</span>
                <select
                  value={studentTimeZone}
                  onChange={(e) => setStudentTimeZone(e.target.value)}
                  className="bg-white border border-indigo-200 rounded-lg px-2 py-1 text-slate-800 font-bold text-xs"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Modal Content / Schedule List */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Your Upcoming Scheduled Lessons
                </h4>
                <button
                  onClick={() => {
                    setIsScheduleModalOpen(false);
                    setIsProposeModalOpen(true);
                  }}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Propose New Time</span>
                </button>
              </div>

              {upcomingLessons.length > 0 ? (
                <div className="space-y-3">
                  {upcomingLessons.map((lesson) => {
                    const studentConverted = formatLessonInStudentTime(lesson);
                    const tutorConverted = lesson.startUtc
                      ? formatUtcInTimeZone(lesson.startUtc, lesson.duration, tutorTimeZone)
                      : { dateStr: lesson.date, timeStr: formatTime12h(lesson.startTime) };

                    return (
                      <div
                        key={lesson.id}
                        className="bg-slate-50 hover:bg-slate-100/80 rounded-2xl p-4 border border-slate-200 transition-all space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 text-sm">{lesson.title || 'Math Lesson'}</span>
                          <span className="px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 text-[10px]">
                            {lesson.status}
                          </span>
                        </div>

                        {/* Dual Timezone Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white rounded-xl p-3 border border-slate-200">
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block">
                              📍 Your Local Time
                            </span>
                            <div className="font-bold text-slate-900 text-xs">
                              {studentConverted.dateStr}
                            </div>
                            <div className="text-slate-700 font-semibold">
                              {studentConverted.timeStr} – {studentConverted.endTimeStr}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {getTimeZoneLabel(studentTimeZone)}
                            </div>
                          </div>

                          <div className="space-y-0.5 border-t sm:border-t-0 sm:border-l border-slate-100 sm:pl-3 pt-2 sm:pt-0">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              🏫 Tutor's Time ({getTimeZoneLabel(tutorTimeZone)})
                            </span>
                            <div className="font-bold text-slate-700 text-xs">
                              {tutorConverted.dateStr}
                            </div>
                            <div className="text-slate-600">
                              {tutorConverted.timeStr}
                            </div>
                          </div>
                        </div>

                        {/* Google Meet & Actions */}
                        <div className="flex items-center justify-between pt-1">
                          <div className="text-slate-500 text-[11px]">
                            Duration: <strong>{lesson.duration} hour(s)</strong> • Fee: <strong>{settings.currency}{lesson.fee}</strong>
                          </div>
                          {lesson.googleMeetUrl && (
                            <a
                              href={lesson.googleMeetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg inline-flex items-center gap-1 shadow-2xs"
                            >
                              <Video className="w-3.5 h-3.5" />
                              <span>Join Meet</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-200 text-slate-500 text-xs space-y-3">
                  <p>You have no scheduled lessons right now.</p>
                  <button
                    onClick={() => {
                      setIsScheduleModalOpen(false);
                      setIsProposeModalOpen(true);
                    }}
                    className="bg-indigo-600 text-white font-bold px-4 py-2 rounded-xl text-xs"
                  >
                    Propose a Schedule
                  </button>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => setIsScheduleModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setIsScheduleModalOpen(false);
                  setIsProposeModalOpen(true);
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Propose a Schedule</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: "PROPOSE A SCHEDULE" FORM (Interactive Dual Timezone)   */}
      {/* ================================================================= */}
      {isProposeModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-700 to-blue-700 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                  <PlusCircle className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold">Propose a Lesson Schedule</h3>
                  <p className="text-xs text-indigo-100">Select a date and time in your local timezone</p>
                </div>
              </div>
              <button
                onClick={() => setIsProposeModalOpen(false)}
                className="text-white/70 hover:text-white p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Proposal Form */}
            <form onSubmit={handleProposeSubmit} className="p-6 space-y-4">
              
              {/* Timezone banner */}
              <div className="bg-indigo-50/80 rounded-xl p-3 border border-indigo-200 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-indigo-900 font-semibold">
                  <Globe className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Your Timezone:</span>
                </div>
                <select
                  value={studentTimeZone}
                  onChange={(e) => setStudentTimeZone(e.target.value)}
                  className="bg-white border border-indigo-200 rounded-lg px-2 py-1 text-slate-800 font-bold text-xs"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date & Time Pickers */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Proposed Date</label>
                  <input
                    type="date"
                    required
                    value={proposeDate}
                    onChange={(e) => setProposeDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Proposed Time</label>
                  <input
                    type="time"
                    required
                    value={proposeTime}
                    onChange={(e) => setProposeTime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Duration selector */}
              <div className="space-y-1 text-xs">
                <label className="font-bold text-slate-700 block">Lesson Duration</label>
                <div className="grid grid-cols-4 gap-2">
                  {[0.5, 1.0, 1.5, 2.0].map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => setProposeDuration(dur)}
                      className={`py-2 rounded-xl font-bold border transition-all ${
                        proposeDuration === dur
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {dur} hr{dur > 1 ? 's' : ''}
                    </button>
                  ))}
                </div>
              </div>

              {/* LIVE TIMEZONE CONVERSION PREVIEW */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2 text-xs shadow-inner">
                <div className="flex items-center justify-between text-indigo-300 font-bold text-[11px] uppercase tracking-wider pb-1 border-b border-slate-800">
                  <span>Time Zone Conversion Preview</span>
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Your local time:</span>
                    <strong className="text-emerald-300">
                      {formatDateDisplay(proposeDate)} at {formatTime12h(proposeTime)} ({getTimeZoneLabel(studentTimeZone)})
                    </strong>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-400">Tutor's local time:</span>
                    <strong className="text-amber-300">
                      {tutorConverted.displayDate} at {tutorConverted.time12} ({tutorConverted.timeZoneAbbr})
                    </strong>
                  </div>
                </div>
              </div>

              {/* Optional message for tutor */}
              <div className="space-y-1 text-xs">
                <label className="font-bold text-slate-700 block">Note for Tutor (Optional)</label>
                <textarea
                  value={proposeMessage}
                  onChange={(e) => setProposeMessage(e.target.value)}
                  placeholder="e.g., Requesting help with Calculus homework, exam review..."
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsProposeModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProposal}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm active:scale-98 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingProposal ? 'Submitting...' : 'Submit Proposal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: STUDENT REQUEST CANCELLATION DIALOG                      */}
      {/* ================================================================= */}
      {cancelLessonTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            
            <div className="bg-rose-50 border-b border-rose-100 p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Request Lesson Cancellation</h3>
                  <p className="text-xs text-slate-500">Send cancellation request to your tutor</p>
                </div>
              </div>
              <button
                onClick={() => setCancelLessonTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelRequest} className="p-6 space-y-4 text-xs">
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-1 text-slate-700">
                <div className="font-bold text-slate-900 text-sm">{cancelLessonTarget.title || 'Math Lesson'}</div>
                <div>
                  Date: <strong>{formatDateDisplay(cancelLessonTarget.date)}</strong> at <strong>{formatTime12h(cancelLessonTarget.startTime)}</strong>
                </div>
                <div>Duration: <strong>{cancelLessonTarget.duration} hr</strong></div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Reason for Cancellation (Optional)</label>
                <textarea
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  placeholder="e.g., School schedule conflict, family event..."
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <p className="text-slate-500 text-[11px]">
                Your tutor will be notified of this request. Once accepted by the tutor, your remaining package balance will be preserved.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCancelLessonTarget(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
                >
                  Keep Lesson
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCancel}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-xl transition-all disabled:opacity-50"
                >
                  {isSubmittingCancel ? 'Submitting...' : 'Send Cancellation Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
