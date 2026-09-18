import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Calendar as CalendarIcon, 
  Clock, 
  Video, 
  CheckCircle2, 
  Copy, 
  Check, 
  AlertCircle,
  Sparkles,
  Link as LinkIcon,
  Loader2,
  Globe,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Repeat,
  CalendarDays,
  Plus,
  Trash2,
  CalendarRange
} from 'lucide-react';
import { Student, LessonPackage, Lesson, PaymentStatus, AppSettings } from '../types';
import { 
  toDateInputValue, 
  formatTime12h, 
  formatEndTime, 
  formatDateDisplay,
  formatShortDate,
  parseLocalDate,
  addDays,
  generateRecurringDates,
  getDaysInMonth,
  getFirstDayOfMonth
} from '../utils/calendar';
import { 
  createGoogleCalendarMeetEvent, 
  hasGoogleCalendarAuth, 
  authorizeGoogleCalendar,
  isValidGoogleMeetUrl 
} from '../utils/googleCalendar';
import { 
  zonedTimeToUtc, 
  utcToZoned
} from '../utils/timezone';
import { formatStudentLocation } from '../utils/locations';

export type ScheduleMode = 'single' | 'multi_date' | 'recurring';

interface ScheduleLessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  packages: LessonPackage[];
  lessons?: Lesson[];
  settings: AppSettings;
  preSelectedStudentId?: string;
  preSelectedDate?: string;
  preSelectedLesson?: Lesson;
  onScheduleSuccess: (newLessons: Lesson | Lesson[], updatedPackages: LessonPackage[]) => void;
}

const DAY_LABELS = [
  { dayIndex: 1, label: 'Mon', full: 'Monday' },
  { dayIndex: 2, label: 'Tue', full: 'Tuesday' },
  { dayIndex: 3, label: 'Wed', full: 'Wednesday' },
  { dayIndex: 4, label: 'Thu', full: 'Thursday' },
  { dayIndex: 5, label: 'Fri', full: 'Friday' },
  { dayIndex: 6, label: 'Sat', full: 'Saturday' },
  { dayIndex: 0, label: 'Sun', full: 'Sunday' },
];

export const ScheduleLessonModal: React.FC<ScheduleLessonModalProps> = ({
  isOpen,
  onClose,
  students,
  packages,
  lessons = [],
  settings,
  preSelectedStudentId,
  preSelectedDate,
  preSelectedLesson,
  onScheduleSuccess,
}) => {
  const activeStudents = useMemo(() => students.filter((s) => s.status === 'Active'), [students]);
  
  // Scheduling Mode: 'single' | 'multi_date' | 'recurring'
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('single');

  // Basic Details
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    preSelectedStudentId || (activeStudents[0]?.id || '')
  );
  const [title, setTitle] = useState<string>('');
  const [startTime, setStartTime] = useState<string>('19:00');
  const [duration, setDuration] = useState<number>(settings.defaultDuration || 1.0);
  const [fee, setFee] = useState<number>(settings.defaultFee || 350);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('PAID');
  const [packageDeduction, setPackageDeduction] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');

  // 1. Single Date Mode
  const [singleDate, setSingleDate] = useState<string>(preSelectedDate || toDateInputValue(new Date()));

  // 2. Multiple Specific Dates Mode
  const [selectedDates, setSelectedDates] = useState<string[]>([
    preSelectedDate || toDateInputValue(new Date())
  ]);
  const [pickerMonthDate, setPickerMonthDate] = useState<Date>(new Date());

  // 3. Recurring Pattern Mode
  const [recurringStartDate, setRecurringStartDate] = useState<string>(
    preSelectedDate || toDateInputValue(new Date())
  );
  const [recurringDays, setRecurringDays] = useState<number[]>([1, 3]); // Mon, Wed default
  const [recurringInterval, setRecurringInterval] = useState<number>(1); // every 1 week
  const [recurringEndType, setRecurringEndType] = useState<'sessions' | 'until_date'>('sessions');
  const [recurringSessionCount, setRecurringSessionCount] = useState<number>(4);
  const [recurringEndDate, setRecurringEndDate] = useState<string>(
    addDays(preSelectedDate || toDateInputValue(new Date()), 30)
  );

  // Meet creation mode: 'google_api' | 'manual' | 'none'
  const [meetMode, setMeetMode] = useState<'google_api' | 'manual' | 'none'>('google_api');
  const [manualMeetUrl, setManualMeetUrl] = useState<string>('');

  // Copy from existing lesson tracking
  const [copiedBannerInfo, setCopiedBannerInfo] = useState<string | null>(null);
  const [selectedCopyLessonId, setSelectedCopyLessonId] = useState<string>('');

  // Success modal state & async loading
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scheduledLessons, setScheduledLessons] = useState<Lesson[] | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isGoogleAuthed, setIsGoogleAuthed] = useState<boolean>(false);

  useEffect(() => {
    setIsGoogleAuthed(hasGoogleCalendarAuth());
  }, [isOpen]);

  // Handle copying an existing lesson template
  const applyLessonTemplate = (template: Lesson) => {
    console.log('[ScheduleLessonModal.tsx] applyLessonTemplate triggered:', template.id);
    setSelectedStudentId(template.studentId);
    setTitle(template.title);
    setStartTime(template.startTime || '19:00');
    setDuration(template.duration || 1.0);
    setFee(template.fee !== undefined ? template.fee : (settings.defaultFee || 350));
    setPaymentStatus(template.paymentStatus || 'PAID');
    setPackageDeduction(template.packageDeduction !== false);
    setNotes(template.notes || '');

    if (template.googleMeetUrl) {
      setMeetMode('manual');
      setManualMeetUrl(template.googleMeetUrl);
    }

    const studentObj = students.find((s) => s.id === template.studentId);
    setCopiedBannerInfo(`${studentObj ? studentObj.name : 'Student'} – ${template.title} (${template.startTime})`);
  };

  // Sync if preSelectedLesson is provided
  useEffect(() => {
    if (preSelectedLesson && isOpen) {
      applyLessonTemplate(preSelectedLesson);
    }
  }, [preSelectedLesson, isOpen]);

  // Sync if preSelected props change
  useEffect(() => {
    if (preSelectedStudentId) setSelectedStudentId(preSelectedStudentId);
    if (preSelectedDate) {
      setSingleDate(preSelectedDate);
      setSelectedDates([preSelectedDate]);
      setRecurringStartDate(preSelectedDate);
    }
  }, [preSelectedStudentId, preSelectedDate, isOpen]);

  // Auto-fill title and check package balance when student changes
  useEffect(() => {
    if (selectedStudentId) {
      const student = students.find((s) => s.id === selectedStudentId);
      if (student && !preSelectedLesson) {
        setTitle(`${student.subject || 'Math Lesson'}`);
        
        const studentPkgs = packages.filter(
          (p) => p.studentId === selectedStudentId && p.status === 'Active' && p.remainingHours > 0
        );
        const totalRemaining = studentPkgs.reduce((acc, p) => acc + p.remainingHours, 0);
        setPackageDeduction(totalRemaining > 0);
      }
    }
  }, [selectedStudentId, students, packages, preSelectedLesson]);

  if (!isOpen) return null;

  const currentStudent = students.find((s) => s.id === selectedStudentId);
  const currentStudentPackages = packages.filter((p) => p.studentId === selectedStudentId);
  const remainingHours = currentStudentPackages.reduce(
    (acc, p) => acc + (p.status === 'Active' ? Number(p.remainingHours || 0) : 0),
    0
  );

  // Compute target dates array based on chosen schedule mode
  const computedDates: string[] = (() => {
    if (scheduleMode === 'single') {
      return singleDate ? [singleDate] : [];
    }
    if (scheduleMode === 'multi_date') {
      return [...selectedDates].sort();
    }
    if (scheduleMode === 'recurring') {
      return generateRecurringDates(
        recurringStartDate,
        recurringDays,
        recurringEndType === 'sessions' ? recurringSessionCount : 52,
        recurringInterval,
        recurringEndType === 'until_date' ? recurringEndDate : undefined
      );
    }
    return [];
  })();

  const totalSessionsCount = computedDates.length;
  const totalHoursNeeded = totalSessionsCount * Number(duration);
  const totalEstimatedFee = totalSessionsCount * Number(fee);
  const sessionsCoveredByPackage = packageDeduction && remainingHours > 0
    ? Math.min(totalSessionsCount, Math.floor(remainingHours / Number(duration)))
    : 0;

  // Toggle date in multi-date picker
  const toggleDateSelection = (dateStr: string) => {
    setSelectedDates((prev) => {
      if (prev.includes(dateStr)) {
        if (prev.length === 1) return prev; // keep at least 1
        return prev.filter((d) => d !== dateStr);
      } else {
        return [...prev, dateStr].sort();
      }
    });
  };

  // Toggle day of week in recurring mode
  const toggleRecurringDay = (dayIndex: number) => {
    setRecurringDays((prev) => {
      if (prev.includes(dayIndex)) {
        if (prev.length === 1) return prev; // keep at least 1 day
        return prev.filter((d) => d !== dayIndex);
      } else {
        return [...prev, dayIndex].sort();
      }
    });
  };

  const handleConnectGoogle = async () => {
    console.log('[ScheduleLessonModal.tsx] handleConnectGoogle triggered');
    try {
      setErrorMessage(null);
      setStatusMessage('Authorizing Google Calendar & Meet...');
      await authorizeGoogleCalendar();
      console.log('[ScheduleLessonModal.tsx] handleConnectGoogle authorized successfully');
      setIsGoogleAuthed(true);
      setStatusMessage('');
    } catch (err: any) {
      console.error('[ScheduleLessonModal.tsx] handleConnectGoogle failed:', err);
      setErrorMessage(err.message || 'Failed to connect Google Calendar account.');
      setStatusMessage('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[ScheduleLessonModal.tsx] handleSubmit triggered:', {
      scheduleMode,
      selectedStudentId,
      title,
      datesCount: computedDates.length,
      computedDates,
      startTime,
      duration,
      fee,
      paymentStatus,
      packageDeduction,
      meetMode,
    });

    if (!selectedStudentId) {
      setErrorMessage('Please select a student.');
      return;
    }

    if (computedDates.length === 0) {
      setErrorMessage('Please specify at least one lesson date.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    let actualMeetUrl = '';
    let calEventId = `local_cal_${Date.now()}`;

    // 1. Google Meet handling
    if (meetMode === 'google_api') {
      try {
        console.log('[ScheduleLessonModal.tsx] creating Google Calendar Meet event...');
        setStatusMessage(
          computedDates.length > 1
            ? `Creating Google Meet room for ${computedDates.length} sessions...`
            : 'Creating Google Calendar event with authentic Google Meet link...'
        );
        const eventResult = await createGoogleCalendarMeetEvent({
          summary: title.trim() || `${currentStudent?.name} - Math Lesson`,
          description: notes.trim() ? `${notes.trim()}\n\nMath Tutoring Session` : 'Math Tutoring Session',
          studentEmail: currentStudent?.email,
          date: computedDates[0],
          startTime,
          durationHours: Number(duration),
          timeZone: settings.timezone || 'Asia/Manila',
          calendarId: settings.calendarId || 'primary',
        });

        calEventId = eventResult.eventId;
        actualMeetUrl = eventResult.meetUrl;
        setIsGoogleAuthed(true);
        console.log('[ScheduleLessonModal.tsx] Google Calendar Meet event created:', {
          eventId: calEventId,
          meetUrl: actualMeetUrl,
        });

        if (!actualMeetUrl) {
          console.warn('[ScheduleLessonModal.tsx] Google Calendar created the event but no conference URL was attached.');
        }
      } catch (err: any) {
        console.error('[ScheduleLessonModal.tsx] Google Calendar error:', err);
        setErrorMessage(
          `Google Calendar API: ${err.message}. You can switch to "Paste Google Meet Link" to proceed without API.`
        );
        setIsSubmitting(false);
        setStatusMessage('');
        return;
      }
    } else if (meetMode === 'manual') {
      if (manualMeetUrl && !isValidGoogleMeetUrl(manualMeetUrl)) {
        if (!window.confirm('The pasted link does not look like a standard Google Meet URL (https://meet.google.com/xxx-xxxx-xxx). Do you want to save it anyway?')) {
          console.warn('[ScheduleLessonModal.tsx] user cancelled invalid meet url confirmation');
          setIsSubmitting(false);
          return;
        }
      }
      actualMeetUrl = manualMeetUrl.trim();
    }

    // 2. Package deduction computation across the batch
    let updatedPackages = [...packages];
    let runningRemainingHours = remainingHours;

    const tutorTz = settings.timezone || 'Asia/Manila';
    const studentTz = currentStudent?.timeZone || 'Asia/Dubai';
    const nowIso = new Date().toISOString();

    const createdLessons: Lesson[] = computedDates.map((lessonDate, idx) => {
      const lessonId = `LES-${Date.now()}-${idx + 1}`;
      const startUtc = zonedTimeToUtc(lessonDate, startTime, tutorTz);
      const startMs = new Date(startUtc).getTime();
      const endMs = startMs + Math.round(Number(duration) * 3600 * 1000);
      const endUtc = new Date(endMs).toISOString();

      let isDeducted = false;
      let packageIdUsed = '';

      if (packageDeduction && runningRemainingHours >= Number(duration)) {
        // Find active package to cover this lesson
        let hoursNeeded = Number(duration);
        for (let pIdx = 0; pIdx < updatedPackages.length; pIdx++) {
          const pkg = updatedPackages[pIdx];
          if (pkg.studentId === selectedStudentId && pkg.status === 'Active' && hoursNeeded > 0) {
            packageIdUsed = pkg.id;
            const toCover = Math.min(Number(pkg.remainingHours ?? pkg.totalHours ?? 0), hoursNeeded);
            hoursNeeded -= toCover;
            runningRemainingHours -= toCover;
            isDeducted = true;
          }
        }
      }

      return {
        id: lessonId,
        studentId: selectedStudentId,
        calendarEventId: `${calEventId}_${idx}`,
        title: title.trim() || `${currentStudent?.name} - Math Lesson`,
        date: lessonDate,
        startTime,
        duration: Number(duration),
        fee: Number(fee),
        paymentStatus,
        packageDeduction: isDeducted,
        packageId: packageIdUsed || undefined,
        googleMeetUrl: actualMeetUrl,
        startUtc,
        endUtc,
        tutorTimeZone: tutorTz,
        studentTimeZone: studentTz,
        status: 'Scheduled',
        notes: notes.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });

    console.log('[ScheduleLessonModal.tsx] successfully created batch lessons:', createdLessons);
    setScheduledLessons(createdLessons);
    setIsSubmitting(false);
    setStatusMessage('');

    onScheduleSuccess(createdLessons.length === 1 ? createdLessons[0] : createdLessons, updatedPackages);
  };

  const handleCopyPortalLink = () => {
    console.log('[ScheduleLessonModal.tsx] handleCopyPortalLink triggered');
    if (!currentStudent) return;
    const url = `${window.location.origin}/student/${currentStudent.portalToken}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const handleResetAndClose = () => {
    console.log('[ScheduleLessonModal.tsx] handleResetAndClose triggered');
    setScheduledLessons(null);
    setErrorMessage(null);
    setStatusMessage('');
    setCopiedBannerInfo(null);
    onClose();
  };

  // Mini calendar helpers for multi-date selection
  const currentMonthYear = pickerMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const year = pickerMonthDate.getFullYear();
  const month = pickerMonthDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month); // 0 = Sun

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full my-6 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <CalendarRange className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Schedule Math Lessons</h3>
              <p className="text-xs text-slate-400">Single date, recurring series, or multi-date batch scheduling</p>
            </div>
          </div>
          <button
            onClick={handleResetAndClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {scheduledLessons ? (
          <div className="p-6 space-y-5">
            <div className="text-center py-2">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-2.5">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-xl font-bold text-slate-900">
                {scheduledLessons.length === 1 
                  ? 'Lesson Scheduled Successfully!' 
                  : `${scheduledLessons.length} Lessons Scheduled Successfully!`}
              </h4>
              <p className="text-sm text-slate-600 mt-1">
                For <strong className="text-slate-900">{currentStudent?.name}</strong> •{' '}
                <strong className="text-indigo-600">{formatTime12h(startTime)}</strong> ({duration} hr/session)
              </p>
            </div>

            {/* List of scheduled dates */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3 text-xs">
              <div className="font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                <span>Scheduled Session Dates ({scheduledLessons.length})</span>
                <span className="text-indigo-700 font-semibold">{settings.currency}{totalEstimatedFee} Total</span>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {scheduledLessons.map((l, i) => (
                  <div key={l.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-[10px]">
                        {i + 1}
                      </span>
                      <span className="font-semibold text-slate-900">{formatDateDisplay(l.date)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {l.packageDeduction ? (
                        <span className="bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded text-[10px] border border-emerald-200">
                          Package Hour
                        </span>
                      ) : (
                        <span className="bg-slate-100 text-slate-600 font-medium px-2 py-0.5 rounded text-[10px]">
                          Standalone
                        </span>
                      )}
                      <span className="text-slate-600 font-mono">{formatTime12h(l.startTime)}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Google Meet Link confirmation */}
              {scheduledLessons[0]?.googleMeetUrl && (
                <div className="flex items-center justify-between gap-2.5 text-emerald-800 font-medium bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <Video className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-emerald-900">Google Meet Attached</span>
                      <span className="block text-[11px] font-mono text-emerald-700 truncate max-w-sm">
                        {scheduledLessons[0].googleMeetUrl}
                      </span>
                    </div>
                  </div>
                  <a
                    href={scheduledLessons[0].googleMeetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 shrink-0 shadow-xs"
                  >
                    <Video className="w-3.5 h-3.5" />
                    Test Link
                  </a>
                </div>
              )}
            </div>

            {/* Student portal link box */}
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">Student's Private Portal Link</span>
                <span className="text-[11px] text-indigo-700 font-medium">All scheduled sessions show automatically</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/student/${currentStudent?.portalToken}`}
                  className="bg-white text-xs text-slate-700 px-3 py-2 rounded-lg border border-indigo-200 flex-1 font-mono select-all"
                />
                <button
                  id="btn-copy-student-link-modal"
                  onClick={handleCopyPortalLink}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copied!' : 'Copy Link'}
                </button>
              </div>
            </div>

            {/* Footer button */}
            <div className="flex items-center justify-end pt-1">
              <button
                id="btn-done-modal"
                onClick={handleResetAndClose}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition-colors shadow-sm cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            
            {/* Error & Status Alert */}
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">{errorMessage}</div>
              </div>
            )}

            {/* COPY FROM EXISTING LESSON BAR */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Copy className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Copy Schedule from Existing Lesson</span>
                </label>
                {copiedBannerInfo && (
                  <button
                    type="button"
                    onClick={() => setCopiedBannerInfo(null)}
                    className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                  >
                    Clear template
                  </button>
                )}
              </div>

              {copiedBannerInfo ? (
                <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs px-3 py-2 rounded-lg font-medium">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Copied details from: <strong>{copiedBannerInfo}</strong></span>
                  </div>
                  <span className="text-[10px] bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded font-bold">
                    Details Applied
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedCopyLessonId}
                    onChange={(e) => {
                      const lId = e.target.value;
                      setSelectedCopyLessonId(lId);
                      const target = lessons.find((l) => l.id === lId);
                      if (target) applyLessonTemplate(target);
                    }}
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    <option value="">-- Choose an existing lesson to duplicate details --</option>
                    {lessons.slice(0, 25).map((l) => {
                      const st = students.find((s) => s.id === l.studentId);
                      return (
                        <option key={l.id} value={l.id}>
                          {st?.name || 'Student'} • {l.title} • {formatShortDate(l.date)} {formatTime12h(l.startTime)} ({l.duration}h)
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            {/* STUDENT SELECTOR */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Student <span className="text-rose-500">*</span>
              </label>
              <select
                id="schedule-student-select"
                required
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
              >
                {activeStudents.map((s) => {
                  const pkgs = packages.filter((p) => p.studentId === s.id && p.status === 'Active');
                  const rem = pkgs.reduce((acc, p) => acc + p.remainingHours, 0);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.name} • {s.grade} ({rem > 0 ? `${rem} hrs package balance` : 'No package balance'})
                    </option>
                  );
                })}
              </select>

              {currentStudent && (
                <div className="mt-2 flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                  <span className="text-slate-600">
                    Subject: <strong>{currentStudent.subject || 'Math'}</strong>
                  </span>
                  <span className="font-semibold text-indigo-700">
                    {remainingHours > 0 ? `✓ ${remainingHours} hrs available in package` : 'No active package hours'}
                  </span>
                </div>
              )}
            </div>

            {/* TOPIC / TITLE */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Lesson Topic / Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Linear Equations & Word Problems"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            {/* SCHEDULE MODE TABS */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Schedule Type
              </label>
              <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setScheduleMode('single')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg transition-all cursor-pointer ${
                    scheduleMode === 'single'
                      ? 'bg-white text-indigo-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Single Date</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScheduleMode('multi_date')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg transition-all cursor-pointer ${
                    scheduleMode === 'multi_date'
                      ? 'bg-white text-indigo-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Click Multiple Dates</span>
                </button>

                <button
                  type="button"
                  onClick={() => setScheduleMode('recurring')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg transition-all cursor-pointer ${
                    scheduleMode === 'recurring'
                      ? 'bg-white text-indigo-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Recurring Schedule</span>
                </button>
              </div>
            </div>

            {/* DATES CONFIGURATION PER MODE */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-4 space-y-3">
              
              {/* MODE 1: SINGLE DATE */}
              {scheduleMode === 'single' && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    Lesson Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <CalendarIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={singleDate}
                      onChange={(e) => setSingleDate(e.target.value)}
                      className="w-full pl-9 bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none font-medium"
                    />
                  </div>
                </div>
              )}

              {/* MODE 2: MULTI-DATE INTERACTIVE PICKER */}
              {scheduleMode === 'multi_date' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-800 block">
                        Interactive Calendar Date Picker
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Click any date to add or remove it from the schedule
                      </span>
                    </div>
                    <span className="text-xs font-bold bg-indigo-100 text-indigo-800 px-2.5 py-1 rounded-full border border-indigo-200">
                      {selectedDates.length} Date{selectedDates.length === 1 ? '' : 's'} Selected
                    </span>
                  </div>

                  {/* Month Navigation & Grid */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
                    <div className="flex items-center justify-between mb-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const prev = new Date(pickerMonthDate);
                          prev.setMonth(prev.getMonth() - 1);
                          setPickerMonthDate(prev);
                        }}
                        className="p-1 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="font-bold text-xs text-slate-800">{currentMonthYear}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = new Date(pickerMonthDate);
                          next.setMonth(next.getMonth() + 1);
                          setPickerMonthDate(next);
                        }}
                        className="p-1 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Day labels header */}
                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 mb-1">
                      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                        <div key={d}>{d}</div>
                      ))}
                    </div>

                    {/* Day cells grid */}
                    <div className="grid grid-cols-7 gap-1">
                      {/* Blank cells for offset */}
                      {Array.from({ length: firstDay }).map((_, i) => (
                        <div key={`blank-${i}`} className="h-8" />
                      ))}

                      {/* Month Days */}
                      {Array.from({ length: daysInMonth }).map((_, i) => {
                        const dayNum = i + 1;
                        const mStr = (month + 1).toString().padStart(2, '0');
                        const dStr = dayNum.toString().padStart(2, '0');
                        const fullDateStr = `${year}-${mStr}-${dStr}`;
                        const isSelected = selectedDates.includes(fullDateStr);
                        const isToday = fullDateStr === toDateInputValue(new Date());

                        return (
                          <button
                            key={fullDateStr}
                            type="button"
                            onClick={() => toggleDateSelection(fullDateStr)}
                            className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600 text-white font-bold shadow-xs'
                                : isToday
                                ? 'border border-indigo-400 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {dayNum}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Shortcuts & Selected Tag List */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const tom = addDays(toDateInputValue(new Date()), 1);
                          toggleDateSelection(tom);
                        }}
                        className="text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded-lg"
                      >
                        + Tomorrow
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextW = addDays(toDateInputValue(new Date()), 7);
                          toggleDateSelection(nextW);
                        }}
                        className="text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded-lg"
                      >
                        + Next Week
                      </button>
                    </div>

                    {selectedDates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSelectedDates([toDateInputValue(new Date())])}
                        className="text-[11px] text-rose-600 hover:underline"
                      >
                        Reset Dates
                      </button>
                    )}
                  </div>

                  {/* Selected Dates Pills */}
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 bg-white rounded-xl border border-slate-200">
                    {selectedDates.map((dStr) => (
                      <span
                        key={dStr}
                        className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-800 text-[11px] font-semibold px-2 py-0.5 rounded-lg border border-indigo-200"
                      >
                        <span>{formatShortDate(dStr)}</span>
                        {selectedDates.length > 1 && (
                          <button
                            type="button"
                            onClick={() => toggleDateSelection(dStr)}
                            className="text-indigo-400 hover:text-indigo-700 p-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* MODE 3: WEEKLY RECURRING PATTERN */}
              {scheduleMode === 'recurring' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                      Select Days of the Week <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-7 gap-1.5 text-xs font-bold">
                      {DAY_LABELS.map(({ dayIndex, label }) => {
                        const isChecked = recurringDays.includes(dayIndex);
                        return (
                          <button
                            key={dayIndex}
                            type="button"
                            onClick={() => toggleRecurringDay(dayIndex)}
                            className={`py-2 rounded-xl border transition-all cursor-pointer text-center ${
                              isChecked
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Starting Date
                      </label>
                      <input
                        type="date"
                        value={recurringStartDate}
                        onChange={(e) => setRecurringStartDate(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Frequency
                      </label>
                      <select
                        value={recurringInterval}
                        onChange={(e) => setRecurringInterval(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        <option value={1}>Every Week</option>
                        <option value={2}>Every 2 Weeks (Bi-weekly)</option>
                        <option value={3}>Every 3 Weeks</option>
                        <option value={4}>Every 4 Weeks (Monthly)</option>
                      </select>
                    </div>
                  </div>

                  {/* Stop Condition */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        End Condition
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-lg text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => setRecurringEndType('sessions')}
                          className={`py-1 rounded text-center transition-all ${
                            recurringEndType === 'sessions'
                              ? 'bg-white text-slate-900 font-bold shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          # of Sessions
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecurringEndType('until_date')}
                          className={`py-1 rounded text-center transition-all ${
                            recurringEndType === 'until_date'
                              ? 'bg-white text-slate-900 font-bold shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Until Date
                        </button>
                      </div>
                    </div>

                    {recurringEndType === 'sessions' ? (
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                          Total Sessions
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="1"
                            max="52"
                            value={recurringSessionCount}
                            onChange={(e) => setRecurringSessionCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="w-20 bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                          <div className="flex items-center gap-1 text-[11px] font-semibold">
                            {[4, 8, 10, 12].map((cnt) => (
                              <button
                                key={cnt}
                                type="button"
                                onClick={() => setRecurringSessionCount(cnt)}
                                className={`px-2 py-1 rounded-lg border ${
                                  recurringSessionCount === cnt
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 font-bold'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {cnt}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                          Repeat Until
                        </label>
                        <input
                          type="date"
                          value={recurringEndDate}
                          onChange={(e) => setRecurringEndDate(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Recurring Preview Box */}
                  <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl p-3 text-xs space-y-1.5">
                    <div className="font-bold text-indigo-900 flex items-center justify-between">
                      <span>Schedule Preview ({computedDates.length} sessions)</span>
                      <span className="text-[11px] text-indigo-700">
                        {computedDates.length > 0 ? `${formatShortDate(computedDates[0])} to ${formatShortDate(computedDates[computedDates.length - 1])}` : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                      {computedDates.slice(0, 16).map((d) => (
                        <span key={d} className="bg-white text-indigo-900 border border-indigo-200 text-[10px] font-semibold px-2 py-0.5 rounded">
                          {formatShortDate(d)}
                        </span>
                      ))}
                      {computedDates.length > 16 && (
                        <span className="text-[10px] text-indigo-700 font-semibold self-center">
                          +{computedDates.length - 16} more
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* TIME & TIMEZONE */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Start Time (Tutor Time) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full pl-9 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Duration (per session)
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                >
                  <option value={0.5}>0.5 hr (30m)</option>
                  <option value={1.0}>1.0 hr (60m)</option>
                  <option value={1.5}>1.5 hrs (90m)</option>
                  <option value={2.0}>2.0 hrs (120m)</option>
                  <option value={2.5}>2.5 hrs</option>
                  <option value={3.0}>3.0 hrs</option>
                </select>
              </div>
            </div>

            {/* LIVE MULTI-TIMEZONE SYNC PREVIEW CARD */}
            {(() => {
              const tutorTz = settings.timezone || 'Asia/Manila';
              const studentTz = currentStudent?.timeZone || 'Asia/Dubai';
              const refDate = computedDates[0] || singleDate;
              
              if (!refDate || !startTime) return null;

              try {
                const startUtc = zonedTimeToUtc(refDate, startTime, tutorTz);
                const startMs = new Date(startUtc).getTime();
                const endMs = startMs + Math.round(Number(duration) * 3600 * 1000);
                const endUtc = new Date(endMs).toISOString();

                const tutorStart = utcToZoned(startUtc, tutorTz);
                const tutorEnd = utcToZoned(endUtc, tutorTz);
                const studentStart = utcToZoned(startUtc, studentTz);
                const studentEnd = utcToZoned(endUtc, studentTz);

                const isDiffDay = tutorStart.dateStr !== studentStart.dateStr;
                const studentLocationStr = formatStudentLocation(currentStudent?.country, currentStudent?.city);

                return (
                  <div className="bg-gradient-to-br from-indigo-50/90 via-slate-50 to-emerald-50/50 border border-indigo-200/90 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-indigo-950 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                        <Globe className="w-3.5 h-3.5 text-indigo-600" />
                        Automatic Multi-Timezone Sync
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        Student sees their local time
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-0.5">
                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          🇵🇭 Tutor Schedule ({tutorStart.timeZoneAbbr})
                        </div>
                        <div className="font-bold text-slate-900 text-sm">
                          {tutorStart.time12} – {tutorEnd.time12}
                        </div>
                      </div>

                      <div className="bg-white p-2.5 rounded-xl border border-indigo-200 shadow-2xs space-y-0.5">
                        <div className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider flex items-center justify-between">
                          <span>Student Local Time ({studentStart.timeZoneAbbr})</span>
                          {isDiffDay && (
                            <span className="bg-amber-100 text-amber-800 text-[9px] px-1.5 py-0.2 rounded font-bold">
                              {studentStart.dateStr > tutorStart.dateStr ? '+1 Day' : '-1 Day'}
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-indigo-900 text-sm">
                          {studentStart.time12} – {studentEnd.time12}
                        </div>
                        {studentLocationStr && (
                          <div className="text-[10px] text-indigo-700 font-medium flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>{studentLocationStr}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              } catch (e) {
                return null;
              }
            })()}

            {/* FEE & PAYMENT STATUS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Fee per Session ({settings.currency})
                </label>
                <div className="relative">
                  <span className="text-slate-400 absolute left-3 top-2 font-bold text-xs">
                    {settings.currency}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={fee}
                    onChange={(e) => setFee(e.target.value === '' ? ('' as any) : Number(e.target.value))}
                    className="w-full pl-8 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Payment Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                >
                  <option value="PAID">PAID</option>
                  <option value="UNPAID">UNPAID</option>
                  <option value="PENDING">PENDING</option>
                </select>
              </div>
            </div>

            {/* PACKAGE DEDUCTION SUMMARY */}
            <div className="pt-1">
              <label className="flex items-start gap-3 p-3.5 bg-indigo-50/50 hover:bg-indigo-50 border border-indigo-200/80 rounded-xl cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={packageDeduction}
                  onChange={(e) => setPackageDeduction(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 mt-0.5"
                />
                <div className="text-xs flex-1">
                  <span className="font-bold text-slate-900 block">
                    Deduct package hours automatically
                  </span>
                  <span className="text-slate-600 block mt-0.5">
                    {totalSessionsCount > 1 ? (
                      packageDeduction && remainingHours > 0 ? (
                        sessionsCoveredByPackage >= totalSessionsCount ? (
                          <strong className="text-emerald-700">
                            ✓ All {totalSessionsCount} sessions ({totalHoursNeeded} hrs) will be deducted from package balance ({remainingHours - totalHoursNeeded} hrs will remain).
                          </strong>
                        ) : (
                          <strong className="text-amber-800">
                            ⚠️ First {sessionsCoveredByPackage} session(s) covered by package ({sessionsCoveredByPackage * Number(duration)} hrs). Remaining {totalSessionsCount - sessionsCoveredByPackage} session(s) will be standalone.
                          </strong>
                        )
                      ) : (
                        <span className="text-slate-500">Student has no active package hours; sessions will be standalone.</span>
                      )
                    ) : (
                      <span className="text-slate-500">
                        Remaining after lesson:{' '}
                        <strong className="text-indigo-700">
                          {Math.max(0, remainingHours - (packageDeduction ? Number(duration) : 0))} hours
                        </strong>
                      </span>
                    )}
                  </span>
                </div>
              </label>
            </div>

            {/* GOOGLE MEET CONFIGURATION */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-indigo-600" />
                  <span>Google Meet Video Conference</span>
                </span>
                {isGoogleAuthed && meetMode === 'google_api' && (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" />
                    Google Connected
                  </span>
                )}
              </div>

              {/* Mode Tabs */}
              <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMeetMode('google_api')}
                  className={`py-2 px-2.5 rounded-xl border transition-all text-center cursor-pointer ${
                    meetMode === 'google_api'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-bold'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Create via Google API
                </button>

                <button
                  type="button"
                  onClick={() => setMeetMode('manual')}
                  className={`py-2 px-2.5 rounded-xl border transition-all text-center cursor-pointer ${
                    meetMode === 'manual'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-bold'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Paste Meet Link
                </button>

                <button
                  type="button"
                  onClick={() => setMeetMode('none')}
                  className={`py-2 px-2.5 rounded-xl border transition-all text-center cursor-pointer ${
                    meetMode === 'none'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-bold'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  No Meet Link
                </button>
              </div>

              {/* Mode details */}
              {meetMode === 'google_api' && (
                <div className="text-xs space-y-2 pt-1">
                  <p className="text-slate-600 text-[11px] leading-relaxed">
                    Uses official Google Calendar API with <code>conferenceDataVersion=1</code> to create a genuine Google Meet room returned by Google.
                  </p>
                  {!isGoogleAuthed && (
                    <button
                      type="button"
                      onClick={handleConnectGoogle}
                      className="w-full bg-white hover:bg-slate-100 text-indigo-700 font-bold py-2 px-3 rounded-xl border border-indigo-200 text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Video className="w-3.5 h-3.5 text-blue-600" />
                      <span>Connect Google Calendar Account (One-Time)</span>
                    </button>
                  )}
                </div>
              )}

              {meetMode === 'manual' && (
                <div className="space-y-1.5 pt-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Enter Real Google Meet URL
                  </label>
                  <div className="relative">
                    <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="url"
                      value={manualMeetUrl}
                      onChange={(e) => setManualMeetUrl(e.target.value)}
                      placeholder="https://meet.google.com/abc-defg-hij"
                      className="w-full pl-8 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Paste an authentic meeting link created on Google Meet. Applied to all scheduled sessions.
                  </p>
                </div>
              )}

              {meetMode === 'none' && (
                <p className="text-[11px] text-slate-500 italic pt-1">
                  No video conference will be attached. You can add one later.
                </p>
              )}
            </div>

            {/* NOTES */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Lesson Notes / Agenda (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Bring scientific calculator; focus on quadratic formula..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            {/* SUBMIT BUTTON */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-xs text-slate-500">
                {statusMessage && (
                  <span className="flex items-center gap-1.5 text-indigo-600 font-medium animate-pulse">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {statusMessage}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || totalSessionsCount === 0}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-2.5 rounded-xl text-sm transition-all shadow-sm hover:shadow flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Scheduling {totalSessionsCount} Lesson{totalSessionsCount === 1 ? '' : 's'}...</span>
                    </>
                  ) : (
                    <>
                      <CalendarIcon className="w-4 h-4" />
                      <span>
                        {totalSessionsCount <= 1
                          ? 'Schedule Lesson'
                          : `Schedule ${totalSessionsCount} Lessons`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
