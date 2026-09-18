import React, { useState, useMemo } from 'react';
import { 
  Users, 
  Calendar as CalendarIcon, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Hourglass, 
  Video, 
  PlusCircle, 
  ExternalLink, 
  DollarSign, 
  ArrowRight, 
  Sparkles, 
  Smartphone, 
  AlertTriangle, 
  XCircle, 
  Check, 
  X, 
  Globe, 
  MessageSquare,
  MapPin,
  Target
} from 'lucide-react';
import { Student, LessonPackage, Lesson, AppSettings, PaymentStatus, User, ScheduleProposal, StudentProgressReport } from '../types';
import { formatDateDisplay, formatTime12h, formatEndTime } from '../utils/calendar';
import { formatUtcInTimeZone, checkScheduleConflict, getTimeZoneLabel, utcToZoned } from '../utils/timezone';
import { formatStudentLocation } from '../utils/locations';
import { CancelLessonModal } from './CancelLessonModal';
import { getStudentTeacherFocusNote } from '../utils/progress';

interface DashboardViewProps {
  currentUser?: User | null;
  students: Student[];
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  settings: AppSettings;
  onOpenScheduleModal: (studentId?: string) => void;
  onOpenAddStudentModal: () => void;
  onOpenPackageModal: (studentId?: string) => void;
  onSelectStudentForPortal: (studentId: string) => void;
  onUpdatePaymentStatus: (lessonId: string, status: PaymentStatus) => void;
  onToggleLessonCompletion: (lessonId: string) => void;
  onCancelLesson?: (lessonId: string, reason?: string, refundPackage?: boolean) => void;
  onAcceptProposal?: (proposalId: string) => void;
  onRejectProposal?: (proposalId: string, reason?: string) => void;
  onAcceptCancellation?: (lessonId: string) => void;
  onRejectCancellation?: (lessonId: string) => void;
  onViewCalendar: () => void;
  onViewStudents: () => void;
  onViewDeployment: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  students = [],
  packages = [],
  lessons = [],
  proposals = [],
  progressReports = [],
  settings,
  onOpenScheduleModal,
  onOpenAddStudentModal,
  onOpenPackageModal,
  onSelectStudentForPortal,
  onUpdatePaymentStatus,
  onToggleLessonCompletion,
  onCancelLesson,
  onAcceptProposal,
  onRejectProposal,
  onAcceptCancellation,
  onRejectCancellation,
  onViewCalendar,
  onViewStudents,
  onViewDeployment,
}) => {
  const safeStudents = students || [];
  const safePackages = packages || [];
  const safeLessons = lessons || [];
  const safeProposals = proposals || [];
  const safeReports = progressReports || [];

  const activeStudents = safeStudents.filter((s) => s && s.status === 'Active');
  const tutorName = currentUser?.name || settings?.tutorName || 'Teacher';
  const tutorTimeZone = settings.timezone || 'Asia/Manila';

  // State for Tutor Cancel Modal
  const [lessonToCancel, setLessonToCancel] = useState<Lesson | null>(null);

  // State for lessons list tab (upcoming, completed, all)
  const [lessonsTab, setLessonsTab] = useState<'upcoming' | 'completed' | 'all'>('upcoming');

  // State for rejecting a proposal with reason
  const [rejectingProposalId, setRejectingProposalId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');

  // Calculate this week's start and end dates
  const today = new Date();
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  const startOfWeekStr = startOfWeek.toISOString().split('T')[0];
  const endOfWeekStr = endOfWeek.toISOString().split('T')[0];

  // Pending proposals
  const pendingProposals = safeProposals.filter((p) => p && p.status === 'Pending');

  // Pending student cancellation requests
  const pendingCancellationRequests = safeLessons.filter(
    (l) => l && l.status === 'Cancellation Requested'
  );

  // Active upcoming lessons (strictly excludes Cancelled and Completed)
  const upcomingLessons = safeLessons
    .filter((l) => l && (l.status === 'Scheduled' || l.status === 'Cancellation Requested'))
    .sort((a, b) => {
      const aTime = a.startUtc || `${a.date} ${a.startTime}`;
      const bTime = b.startUtc || `${b.date} ${b.startTime}`;
      return aTime.localeCompare(bTime);
    });

  // Completed lessons (sorted newest first)
  const completedLessons = safeLessons
    .filter((l) => l && l.status === 'Completed')
    .sort((a, b) => {
      const aTime = a.completedAt || a.startUtc || `${a.date} ${a.startTime}`;
      const bTime = b.completedAt || b.startUtc || `${b.date} ${b.startTime}`;
      return bTime.localeCompare(aTime);
    });

  const totalCompletedCount = completedLessons.length;
  const totalCompletedHours = completedLessons.reduce((acc, l) => acc + (Number(l.duration) || 1), 0);

  // All lessons sorted newest first
  const allLessonsSorted = [...safeLessons].sort((a, b) => {
    const aTime = a.startUtc || `${a.date} ${a.startTime}`;
    const bTime = b.startUtc || `${b.date} ${b.startTime}`;
    return bTime.localeCompare(aTime);
  });

  const scheduledThisWeek = safeLessons.filter(
    (l) => l && l.date >= startOfWeekStr && l.date <= endOfWeekStr && (l.status === 'Scheduled' || l.status === 'Cancellation Requested')
  ).length;

  const completedThisWeek = safeLessons.filter(
    (l) => l && l.date >= startOfWeekStr && l.date <= endOfWeekStr && l.status === 'Completed'
  ).length;

  const unpaidLessons = safeLessons.filter(
    (l) => l && l.status !== 'Cancelled' && (l.paymentStatus === 'UNPAID' || l.paymentStatus === 'PENDING')
  );
  const totalUnpaidAmount = unpaidLessons.reduce((acc, l) => acc + (l.fee || 0), 0);

  // Calculate remaining hours based on bought packages minus completed lessons for each student
  const studentPackageStats = useMemo(() => {
    return activeStudents.map((student) => {
      const studentPkgs = safePackages.filter((p) => p && p.studentId === student.id);
      const totalPurchased = studentPkgs.reduce((acc, p) => acc + Number(p.totalHours || 0), 0);
      const studentCompleted = safeLessons.filter(
        (l) => l && l.studentId === student.id && l.status === 'Completed' && l.packageDeduction !== false
      );
      const usedHours = studentCompleted.reduce(
        (acc, l) => acc + (Number(l.duration) > 0 ? Number(l.duration) : 1),
        0
      );
      const remaining = Math.max(0, totalPurchased - usedHours);
      return { student, remaining, totalPurchased, usedHours };
    });
  }, [activeStudents, safePackages, safeLessons]);

  const totalRemainingHours = studentPackageStats.reduce((acc, s) => acc + s.remaining, 0);

  // Students with low package balances (<= 1.5 hours remaining) who have purchased packages
  const lowBalanceStudents = studentPackageStats.filter((item) => item.totalPurchased > 0 && item.remaining <= 1.5);

  const nextLesson = upcomingLessons[0];
  const nextLessonStudent = nextLesson ? safeStudents.find((s) => s && s.id === nextLesson.studentId) : null;

  const handleConfirmRejectProposal = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[DashboardView.tsx] handleConfirmRejectProposal triggered for proposalId:', rejectingProposalId, 'reason:', rejectionReason);
    if (!rejectingProposalId) return;
    if (onRejectProposal) {
      onRejectProposal(rejectingProposalId, rejectionReason.trim() || undefined);
    }
    setRejectingProposalId(null);
    setRejectionReason('');
  };

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-white/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                Cloud Synchronized Account
              </span>
              <span className="text-xs text-indigo-300">
                {tutorTimeZone} ({getTimeZoneLabel(tutorTimeZone)})
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Good day, {tutorName}! 👋
            </h1>
            <p className="text-indigo-200 text-sm mt-1 max-w-2xl">
              {currentUser?.businessName || settings.businessName || 'Your Tutoring Hub'} — All student balances, lessons, and schedules synchronize instantly across your phone, tablet, and computer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="btn-dash-quick-schedule"
              onClick={() => onOpenScheduleModal()}
              disabled={activeStudents.length === 0}
              className="bg-white hover:bg-indigo-50 text-indigo-900 font-bold px-4 py-2.5 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-indigo-600" />
              <span>+ Schedule Lesson</span>
            </button>
            <button
              id="btn-dash-add-student"
              onClick={onOpenAddStudentModal}
              className="bg-indigo-700 hover:bg-indigo-600 text-white font-medium px-3.5 py-2.5 rounded-xl text-sm border border-indigo-500/50 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>+ Add Student</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SECTION: PENDING STUDENT CANCELLATION REQUESTS                    */}
      {/* ================================================================= */}
      {pendingCancellationRequests.length > 0 && (
        <div className="bg-amber-50/80 border-2 border-amber-300/80 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-950">Student Cancellation Requests</h3>
                <p className="text-xs text-amber-800">
                  {pendingCancellationRequests.length} student{pendingCancellationRequests.length > 1 ? 's have' : ' has'} requested to cancel a lesson.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-200 text-amber-900">
              {pendingCancellationRequests.length} Pending
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            {pendingCancellationRequests.map((reqLesson) => {
              const student = students.find((s) => s.id === reqLesson.studentId);
              return (
                <div
                  key={reqLesson.id}
                  className="bg-white rounded-xl p-4 border border-amber-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <strong className="text-slate-900 text-sm">{student?.name || 'Student'}</strong>
                      <span className="text-slate-400">•</span>
                      <span className="font-bold text-slate-800">{reqLesson.title || 'Math Lesson'}</span>
                    </div>
                    <div className="text-slate-600">
                      Scheduled: <strong>{formatDateDisplay(reqLesson.date)}</strong> at <strong>{formatTime12h(reqLesson.startTime)}</strong> ({reqLesson.duration} hr)
                    </div>
                    {reqLesson.cancellationReason && (
                      <div className="text-amber-900 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/60 italic">
                        Reason from student: "{reqLesson.cancellationReason}"
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <button
                      onClick={() => onAcceptCancellation && onAcceptCancellation(reqLesson.id)}
                      className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept Cancellation</span>
                    </button>
                    <button
                      onClick={() => onRejectCancellation && onRejectCancellation(reqLesson.id)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Decline & Keep</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION: PENDING SCHEDULE PROPOSALS (Student Booking Proposals)   */}
      {/* ================================================================= */}
      {pendingProposals.length > 0 && (
        <div className="bg-indigo-50/80 border-2 border-indigo-300 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
                <CalendarIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-indigo-950">Student Schedule Proposals</h3>
                <p className="text-xs text-indigo-700">
                  Review and accept proposed lesson dates and times from students
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-600 text-white">
              {pendingProposals.length} New Proposal{pendingProposals.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="space-y-3 pt-1">
            {pendingProposals.map((proposal) => {
              const student = safeStudents.find((s) => s && s.id === proposal.studentId);
              
              // Calculate timezone displays
              const studentTimeFormatted = proposal.startUtc
                ? formatUtcInTimeZone(proposal.startUtc, proposal.duration, proposal.studentTimeZone)
                : { dateStr: proposal.proposedDate, timeStr: formatTime12h(proposal.proposedTime) };

              const tutorTimeFormatted = proposal.startUtc
                ? formatUtcInTimeZone(proposal.startUtc, proposal.duration, tutorTimeZone)
                : { dateStr: proposal.proposedDate, timeStr: formatTime12h(proposal.proposedTime) };

              // Check for conflict against active lessons
              const conflictCheck = proposal.startUtc && proposal.endUtc
                ? checkScheduleConflict(proposal.startUtc, proposal.endUtc, safeLessons)
                : null;
              const hasConflict = Boolean(conflictCheck?.hasConflict && conflictCheck?.conflictingLesson);
              const conflictingLesson = conflictCheck?.conflictingLesson;

              return (
                <div
                  key={proposal.id}
                  className={`bg-white rounded-2xl p-4 border transition-all text-xs space-y-3 shadow-2xs ${
                    hasConflict ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-slate-900 text-sm">{student?.name || 'Student'}</span>
                      <span className="text-slate-500 text-xs">({student?.grade} • {student?.subject})</span>
                      {student && (
                        <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md flex items-center gap-1 border border-slate-200">
                          <MapPin className="w-3 h-3 text-indigo-600 shrink-0" />
                          <span>{formatStudentLocation(student.country, student.city)}</span>
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-indigo-600 font-bold">
                      Requested Duration: {proposal.duration} hour(s)
                    </span>
                  </div>

                  {/* Dual Timezone Visual Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block flex items-center gap-1">
                        <Globe className="w-3 h-3" />
                        <span>Student's Local Time ({getTimeZoneLabel(proposal.studentTimeZone)})</span>
                      </span>
                      <div className="font-bold text-slate-900">
                        {studentTimeFormatted.dateStr}
                      </div>
                      <div className="text-slate-700 font-semibold">
                        {studentTimeFormatted.timeStr}
                      </div>
                    </div>

                    <div className="space-y-0.5 border-t sm:border-t-0 sm:border-l border-slate-200 sm:pl-3 pt-2 sm:pt-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Your Tutor Time ({getTimeZoneLabel(tutorTimeZone)})</span>
                      </span>
                      <div className="font-bold text-slate-900">
                        {tutorTimeFormatted.dateStr}
                      </div>
                      <div className="text-slate-700 font-semibold">
                        {tutorTimeFormatted.timeStr}
                      </div>
                    </div>
                  </div>

                  {/* Student Message if provided */}
                  {proposal.message && (
                    <div className="bg-white rounded-lg p-2.5 border border-slate-200 text-[11px] text-slate-700 italic flex items-start gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>"{proposal.message}"</span>
                    </div>
                  )}

                  {/* Conflict Warning Indicator */}
                  {hasConflict && conflictingLesson && (
                    <div className="bg-rose-100 border border-rose-300 text-rose-900 rounded-xl p-3 flex items-start gap-2 text-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block">Schedule Conflict Detected!</strong>
                        <span>
                          Overlaps with scheduled lesson: <strong>{conflictingLesson.title || 'Scheduled Lesson'}</strong> on {formatDateDisplay(conflictingLesson.date)} at {formatTime12h(conflictingLesson.startTime)}.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      onClick={() => setRejectingProposalId(proposal.id)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>

                    <button
                      onClick={() => onAcceptProposal && onAcceptProposal(proposal.id)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2 rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-98"
                    >
                      <Check className="w-4 h-4" />
                      <span>Accept & Schedule</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION: TEACHER FOCUS ALERTS (LOW SCORES FROM LAST 2 WEEKS)     */}
      {/* ================================================================= */}
      {(() => {
        const studentsWithLowScores = safeStudents
          .filter((s) => s && s.status === 'Active')
          .map((s) => ({
            student: s,
            focus: getStudentTeacherFocusNote(s, safeReports),
          }))
          .filter((item) => item.focus.hasLowScores);

        if (studentsWithLowScores.length === 0) return null;

        return (
          <div className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold shadow-2xs">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <span>Teacher Focus: Low Scores in Last 2 Weeks</span>
                    <span className="text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.5 rounded-full">
                      {studentsWithLowScores.length} Student{studentsWithLowScores.length > 1 ? 's' : ''} Need Review
                    </span>
                  </h3>
                  <p className="text-xs text-amber-800">
                    Instructs the teacher to focus on improving specific topics scoring &lt; 70% recorded from assessments in the last 2 weeks.
                  </p>
                </div>
              </div>
              <button
                onClick={onViewStudents}
                className="text-xs font-bold bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
              >
                <span>Review in Students Tab</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {studentsWithLowScores.map(({ student, focus }) => (
                <div
                  key={student.id}
                  className="bg-white rounded-xl p-3.5 border border-amber-200 shadow-2xs space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 font-bold text-sm">{student.name}</strong>
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                      {student.grade}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-snug">
                    {focus.noteText}
                  </p>
                  {focus.lowTopics.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                        Focus:
                      </span>
                      {focus.lowTopics.map((t) => (
                        <span
                          key={t.topicName}
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900"
                          title={t.assessmentName ? `Latest Score: ${t.percentage}% from ${t.assessmentName}` : undefined}
                        >
                          <span>{t.topicName}</span>
                          <span className="font-mono text-rose-700 font-extrabold bg-rose-50 px-1 rounded border border-rose-200">
                            {t.percentage}%
                          </span>
                          {t.assessmentName && (
                            <span className="text-[10px] text-amber-800/80 font-normal">
                              ({t.assessmentName})
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 6 Key Overview Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Metric 1: Total Active Students */}
        <div 
          onClick={onViewStudents}
          className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Students</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{activeStudents.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Enrolled math students</div>
        </div>

        {/* Metric 2: Scheduled this week */}
        <div 
          onClick={onViewCalendar}
          className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">This Week</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <CalendarIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{scheduledThisWeek}</div>
          <div className="text-[11px] text-slate-500 mt-1">Lessons scheduled</div>
        </div>

        {/* Metric 3: Completed Lessons */}
        <div 
          onClick={() => {
            setLessonsTab('completed');
            const el = document.getElementById('dashboard-lessons-section');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
          className={`bg-white rounded-xl p-4 border transition-all cursor-pointer group shadow-2xs ${
            lessonsTab === 'completed' ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-slate-200 hover:border-emerald-300 hover:shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Completed</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{totalCompletedCount}</div>
          <div className="text-[11px] text-slate-500 mt-1">{completedThisWeek} this week • {totalCompletedHours}h taught</div>
        </div>

        {/* Metric 4: Upcoming Lessons Total */}
        <div 
          onClick={onViewCalendar}
          className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs hover:border-indigo-300 hover:shadow-xs transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Upcoming</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{upcomingLessons.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Pending in schedule</div>
        </div>

        {/* Metric 5: Outstanding / Unpaid */}
        <div className="bg-white rounded-xl p-4 border border-amber-200/80 shadow-2xs bg-amber-50/20">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-900">Unpaid Lessons</span>
            <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-amber-900">{unpaidLessons.length}</div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">
            {settings.currency}{totalUnpaidAmount.toLocaleString()} pending
          </div>
        </div>

        {/* Metric 6: Remaining Hours Across Students */}
        <div className="bg-white rounded-xl p-4 border border-indigo-200 shadow-2xs bg-indigo-50/20">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-900">Package Hours</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Hourglass className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-indigo-900">{totalRemainingHours} hrs</div>
          <div className="text-[11px] text-indigo-700 font-medium mt-1">
            Remaining across all students
          </div>
        </div>
      </div>

      {/* Center Grid: Next Lesson Spotlight + Low Package Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Next Lesson Spotlight Card */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-ping"></span>
              <h2 className="text-base font-bold text-slate-900">Next Upcoming Lesson</h2>
            </div>
            <button
              onClick={onViewCalendar}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
            >
              <span>Full Calendar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {nextLesson && nextLessonStudent ? (
            <div className="bg-slate-50/80 rounded-xl p-5 border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
                    {nextLessonStudent.name} ({nextLessonStudent.grade})
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">{nextLesson.title || 'Math Lesson'}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    nextLesson.paymentStatus === 'PAID'
                      ? 'bg-emerald-100 text-emerald-800'
                      : nextLesson.paymentStatus === 'PENDING'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}>
                    {nextLesson.paymentStatus}
                  </span>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
                    {nextLesson.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{formatDateDisplay(nextLesson.date)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{formatTime12h(nextLesson.startTime)} ({nextLesson.duration} hr)</span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                {nextLesson.googleMeetUrl ? (
                  <a
                    href={nextLesson.googleMeetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-sm hover:shadow transition-all active:scale-98"
                  >
                    <Video className="w-4 h-4" />
                    <span>JOIN GOOGLE MEET</span>
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">No Meet Link</span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onToggleLessonCompletion(nextLesson.id)}
                    className="text-xs bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 font-semibold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Completed</span>
                  </button>
                  <button
                    onClick={() => setLessonToCancel(nextLesson)}
                    className="text-xs bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-semibold px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel Lesson
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <CalendarIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">No upcoming lessons scheduled.</p>
              {activeStudents.length > 0 && (
                <button
                  onClick={() => onOpenScheduleModal()}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg border border-indigo-200 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Schedule a Lesson Now
                </button>
              )}
            </div>
          )}
        </div>

        {/* Low Package Balance Alerts */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Hourglass className="w-4 h-4 text-amber-600" />
                <span>Package Balance Watch</span>
              </h2>
              <span className="text-[11px] font-semibold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                ≤ 1.5 hrs
              </span>
            </div>

            {lowBalanceStudents.length > 0 ? (
              <div className="space-y-2.5">
                {lowBalanceStudents.map(({ student, remaining }) => (
                  <div 
                    key={student.id} 
                    className="p-3 rounded-xl border border-amber-200 bg-amber-50/40 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 block">{student.name}</span>
                      <span className="text-slate-500">{student.grade} • {student.subject}</span>
                      <div className="text-amber-800 font-bold mt-1">
                        {remaining === 0 ? (
                          <span className="text-rose-600 font-bold">0 hours left (Fully consumed)</span>
                        ) : (
                          <span>{remaining} hour remaining</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => onOpenPackageModal(student.id)}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      + Add Package
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
                All active students currently have healthy package balances.
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100">
            <button
              onClick={onViewStudents}
              className="w-full text-center text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              View All Students & Packages →
            </button>
          </div>
        </div>

      </div>

      {/* Lessons Table / List */}
      <div id="dashboard-lessons-section" className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden scroll-mt-6">
        <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {lessonsTab === 'upcoming' && 'Upcoming Scheduled Lessons'}
                {lessonsTab === 'completed' && 'Completed Lessons Record'}
                {lessonsTab === 'all' && 'All Lessons History'}
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {lessonsTab === 'upcoming' && upcomingLessons.length}
                {lessonsTab === 'completed' && completedLessons.length}
                {lessonsTab === 'all' && safeLessons.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tutor-controlled schedule with instant Google Meet joining and completion tracking
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* View Tabs */}
            <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs">
              <button
                onClick={() => setLessonsTab('upcoming')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  lessonsTab === 'upcoming'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upcoming ({upcomingLessons.length})
              </button>
              <button
                onClick={() => setLessonsTab('completed')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  lessonsTab === 'completed'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Completed ({completedLessons.length})</span>
              </button>
              <button
                onClick={() => setLessonsTab('all')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  lessonsTab === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({safeLessons.length})
              </button>
            </div>

            {activeStudents.length > 0 && (
              <button
                onClick={() => onOpenScheduleModal()}
                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs px-3 py-1.5 rounded-lg border border-indigo-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Quick Schedule</span>
              </button>
            )}
          </div>
        </div>

        {(() => {
          const currentList =
            lessonsTab === 'upcoming'
              ? upcomingLessons
              : lessonsTab === 'completed'
              ? completedLessons
              : allLessonsSorted;

          if (currentList.length === 0) {
            return (
              <div className="p-12 text-center text-slate-500 text-sm">
                <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-700">
                  {lessonsTab === 'upcoming' && 'No upcoming lessons scheduled.'}
                  {lessonsTab === 'completed' && 'No lessons marked completed yet.'}
                  {lessonsTab === 'all' && 'No lessons found.'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {lessonsTab === 'completed'
                    ? 'Click "Mark Completed" on any upcoming lesson or calendar event to record it.'
                    : 'Schedule lessons using the Quick Schedule button above.'}
                </p>
              </div>
            );
          }

          return (
            <div className="divide-y divide-slate-100 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-600 uppercase font-bold text-[10px] tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Date & Time</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Topic / Subject</th>
                    <th className="px-5 py-3">Duration & Fee</th>
                    <th className="px-5 py-3">Payment</th>
                    <th className="px-5 py-3">Google Meet</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentList.slice(0, 15).map((lesson) => {
                    const student = students.find((s) => s.id === lesson.studentId);
                    const isCompleted = lesson.status === 'Completed';
                    const isCancelled = lesson.status === 'Cancelled';
                    const isCancellationRequested = lesson.status === 'Cancellation Requested';

                    return (
                      <tr key={lesson.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-3.5 font-medium whitespace-nowrap">
                          <div className="text-slate-900 font-bold">{formatDateDisplay(lesson.date)}</div>
                          <div className="text-indigo-600 font-medium">
                            {formatTime12h(lesson.startTime)} ({lesson.duration} hr)
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {isCompleted && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Completed
                            </span>
                          )}
                          {isCancelled && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                              <XCircle className="w-3 h-3 text-rose-600" />
                              Cancelled
                            </span>
                          )}
                          {isCancellationRequested && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                              Cancellation Req.
                            </span>
                          )}
                          {!isCompleted && !isCancelled && !isCancellationRequested && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                              Scheduled
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{student?.name || 'Unknown Student'}</div>
                          <div className="text-slate-500 text-[11px]">{student?.grade}</div>
                          {(() => {
                            if (!student) return null;
                            const focus = getStudentTeacherFocusNote(student, safeReports);
                            if (!focus.hasLowScores || focus.lowTopics.length === 0) return null;
                            return (
                              <div
                                title={focus.noteText}
                                className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900"
                              >
                                <Target className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>Focus: {focus.lowTopics[0].topicName} ({focus.lowTopics[0].percentage}%)</span>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="font-medium text-slate-800 line-clamp-1">{lesson.title || 'Math Lesson'}</span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="font-bold text-slate-900">{settings.currency}{lesson.fee}</span>
                          {lesson.packageDeduction && (
                            <span className="text-[10px] block text-emerald-700 font-medium">Package deducted</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <select
                            value={lesson.paymentStatus}
                            onChange={(e) => onUpdatePaymentStatus(lesson.id, e.target.value as PaymentStatus)}
                            className={`text-xs font-bold rounded px-2 py-1 border cursor-pointer ${
                              lesson.paymentStatus === 'PAID'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : lesson.paymentStatus === 'PENDING'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}
                          >
                            <option value="PAID">PAID</option>
                            <option value="UNPAID">UNPAID</option>
                            <option value="PENDING">PENDING</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {lesson.googleMeetUrl ? (
                            <a
                              href={lesson.googleMeetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold px-2.5 py-1 rounded-lg border border-indigo-200"
                            >
                              <Video className="w-3 h-3 text-blue-600" />
                              <span>Join Meet</span>
                            </a>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Mark Completed / Revert Button */}
                            {!isCancelled && (
                              <button
                                onClick={() => onToggleLessonCompletion(lesson.id)}
                                title={isCompleted ? "Mark as Scheduled (Undo completion)" : "Mark as Completed"}
                                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                                  isCompleted
                                    ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300'
                                    : 'bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 hover:border-emerald-300 border-slate-200'
                                }`}
                              >
                                <CheckCircle2 className={`w-3.5 h-3.5 ${isCompleted ? 'text-emerald-700' : 'text-slate-400'}`} />
                                <span>{isCompleted ? 'Completed ✓' : 'Mark Completed'}</span>
                              </button>
                            )}

                            {!isCancelled && (
                              <button
                                onClick={() => setLessonToCancel(lesson)}
                                title="Cancel Lesson"
                                className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}

                            {student && (
                              <button
                                onClick={() => onSelectStudentForPortal(student.id)}
                                title="Open Student Portal"
                                className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      {/* Tutor Cancel Lesson Modal */}
      {lessonToCancel && (
        <CancelLessonModal
          isOpen={true}
          lesson={lessonToCancel}
          student={students.find((s) => s.id === lessonToCancel.studentId)}
          settings={settings}
          onClose={() => setLessonToCancel(null)}
          onConfirmCancel={(lessonId, reason, refundPackage) => {
            if (onCancelLesson) {
              onCancelLesson(lessonId, reason, refundPackage);
            }
          }}
        />
      )}

      {/* Reject Proposal Modal */}
      {rejectingProposalId && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-50 border-b border-slate-200 p-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Decline Schedule Proposal</h3>
              <button onClick={() => setRejectingProposalId(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectProposal} className="p-6 space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Note for Student (Optional)</label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g., I have another commitment at this time. How about 4:00 PM instead?"
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectingProposalId(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-xl transition-all"
                >
                  Confirm Decline
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Device Cloud Sync Verification Box */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Cross-Device Synchronization Active</h3>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-full">
                Real-Time Cloud
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Open this website on your phone or in an incognito window, log in with <strong className="text-slate-800">{currentUser?.email}</strong>, and you will see your exact students, packages, and schedules updated instantly.
            </p>
          </div>
        </div>
      </div>

      {/* Free Google Apps Script Deployment Notice Box */}
      <div className="bg-gradient-to-r from-emerald-900 to-slate-900 text-white rounded-2xl p-5 border border-emerald-700/50 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 rounded">
              100% Free Hosting Architecture
            </span>
            <span className="text-xs text-emerald-200 font-medium">Google Apps Script + Google Sheets</span>
          </div>
          <h3 className="text-base font-bold text-white">Export & Deploy to Your Personal Google Account</h3>
          <p className="text-xs text-slate-300">
            Zero hosting fees, zero database fees, free Google Calendar and Google Meet conferences with 15-step setup instructions.
          </p>
        </div>
        <button
          id="btn-dash-view-deploy"
          onClick={onViewDeployment}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2.5 rounded-xl text-xs transition-colors shrink-0 shadow-xs cursor-pointer"
        >
          View Apps Script Code & Deploy Guide →
        </button>
      </div>

    </div>
  );
};
