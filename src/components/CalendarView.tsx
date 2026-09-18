import React, { useState } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  Video, 
  PlusCircle, 
  Edit3, 
  CheckCircle2, 
  XCircle, 
  X, 
  DollarSign, 
  AlertCircle,
  ExternalLink,
  Package as PackageIcon,
  Link as LinkIcon,
  RefreshCw,
  Loader2,
  MapPin,
  Globe,
  Filter,
  CheckCircle,
  HelpCircle,
  Copy
} from 'lucide-react';
import { Lesson, Student, LessonPackage, AppSettings, PaymentStatus, LessonStatus } from '../types';
import { 
  formatDateDisplay, 
  formatShortDate, 
  formatTime12h, 
  formatEndTime, 
  getDaysInMonth, 
  getFirstDayOfMonth, 
  getWeekDays, 
  toDateInputValue 
} from '../utils/calendar';
import { 
  createGoogleCalendarMeetEvent, 
  authorizeGoogleCalendar, 
  hasGoogleCalendarAuth,
  isValidGoogleMeetUrl
} from '../utils/googleCalendar';
import { 
  zonedTimeToUtc, 
  utcToZoned, 
  getTimeZoneLabel, 
  getTimeZoneFriendlyName,
  formatUtcInTimeZone 
} from '../utils/timezone';
import { formatStudentLocation } from '../utils/locations';
import { CancelLessonModal } from './CancelLessonModal';

interface CalendarViewProps {
  lessons?: Lesson[];
  students?: Student[];
  packages?: LessonPackage[];
  settings: AppSettings;
  onOpenScheduleModal: (studentId?: string, date?: string, templateLesson?: Lesson) => void;
  onUpdateLesson: (updated: Lesson) => void;
  onToggleLessonCompletion?: (lessonId: string) => void;
  onCancelLesson: (lessonId: string, reason?: string, refundPackage?: boolean) => void;
  onSelectStudentForPortal: (studentId: string) => void;
}

type CalendarMode = 'month' | 'week' | 'day' | 'agenda';
type StatusFilterType = 'All' | 'Upcoming' | 'Finished' | 'Cancelled';

// Helper to determine if a lesson is finished/completed
export const isLessonFinished = (lesson: Lesson): boolean => {
  return lesson.status === 'Completed';
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  lessons = [],
  students = [],
  packages = [],
  settings,
  onOpenScheduleModal,
  onUpdateLesson,
  onToggleLessonCompletion,
  onCancelLesson,
  onSelectStudentForPortal,
}) => {
  const safeLessons = lessons || [];
  const safeStudents = students || [];
  const safePackages = packages || [];

  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [studentFilter, setStudentFilter] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilterType>('All');
  
  // Selected lesson modal
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  
  // Edit/Reschedule mode inside modal
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isCancellingLesson, setIsCancellingLesson] = useState<boolean>(false);
  const [editDate, setEditDate] = useState<string>('');
  const [editStartTime, setEditStartTime] = useState<string>('');
  const [editDuration, setEditDuration] = useState<number>(1.0);
  const [editFee, setEditFee] = useState<number>(350);
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('PAID');
  const [editStatus, setEditStatus] = useState<LessonStatus>('Scheduled');
  const [editPackageDeduction, setEditPackageDeduction] = useState<boolean>(true);
  const [editMeetUrl, setEditMeetUrl] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [isRegeneratingMeet, setIsRegeneratingMeet] = useState<boolean>(false);
  const [meetError, setMeetError] = useState<string | null>(null);

  const handleOpenLessonDetail = (lesson: Lesson) => {
    console.log('[CalendarView.tsx] handleOpenLessonDetail triggered for lesson:', lesson.id);
    setSelectedLesson(lesson);
    setIsEditing(false);
    setEditDate(lesson.date);
    setEditStartTime(lesson.startTime);
    setEditDuration(lesson.duration);
    setEditFee(lesson.fee);
    setEditPaymentStatus(lesson.paymentStatus);
    setEditStatus(lesson.status);
    setEditPackageDeduction(lesson.packageDeduction);
    setEditMeetUrl(lesson.googleMeetUrl || '');
    setEditNotes(lesson.notes || '');
    setMeetError(null);
  };

  const handleRegenerateGoogleMeet = async () => {
    console.log('[CalendarView.tsx] handleRegenerateGoogleMeet triggered for lesson:', selectedLesson?.id);
    if (!selectedLesson) return;
    const student = students.find((s) => s.id === selectedLesson.studentId);
    try {
      setIsRegeneratingMeet(true);
      setMeetError(null);
      const eventResult = await createGoogleCalendarMeetEvent({
        summary: selectedLesson.title || `${student?.name} - Math Lesson`,
        description: `Math Tutoring Session\nStudent: ${student?.name}`,
        studentEmail: student?.email,
        date: editDate || selectedLesson.date,
        startTime: editStartTime || selectedLesson.startTime,
        durationHours: Number(editDuration || selectedLesson.duration),
        timeZone: settings.timezone || 'Asia/Manila',
        calendarId: settings.calendarId || 'primary',
      });

      if (eventResult.meetUrl) {
        setEditMeetUrl(eventResult.meetUrl);
        const updated = {
          ...selectedLesson,
          googleMeetUrl: eventResult.meetUrl,
          calendarEventId: eventResult.eventId,
          updatedAt: new Date().toISOString(),
        };
        console.log('[CalendarView.tsx] handleRegenerateGoogleMeet regenerated meet URL successfully:', eventResult.meetUrl);
        onUpdateLesson(updated);
        setSelectedLesson(updated);
      } else {
        console.warn('[CalendarView.tsx] Google created calendar event without Meet URL attached');
        setMeetError('Google created the calendar event, but did not attach a Meet conference.');
      }
    } catch (err: any) {
      console.error('[CalendarView.tsx] handleRegenerateGoogleMeet error:', err);
      setMeetError(`Google Calendar error: ${err.message}`);
    } finally {
      setIsRegeneratingMeet(false);
    }
  };

  const handleSaveLessonEdit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[CalendarView.tsx] handleSaveLessonEdit triggered for lesson:', selectedLesson?.id, {
      editDate,
      editStartTime,
      editDuration,
      editStatus,
      editPaymentStatus,
    });
    if (!selectedLesson) return;

    const tutorTz = settings.timezone || 'Asia/Manila';
    const student = students.find((s) => s.id === selectedLesson.studentId);
    const studentTz = student?.timeZone || selectedLesson.studentTimeZone || 'Asia/Dubai';

    const startUtc = zonedTimeToUtc(editDate, editStartTime, tutorTz);
    const endUtc = new Date(new Date(startUtc).getTime() + Math.round(Number(editDuration) * 3600 * 1000)).toISOString();

    const updated: Lesson = {
      ...selectedLesson,
      date: editDate,
      startTime: editStartTime,
      duration: Number(editDuration),
      startUtc,
      endUtc,
      tutorTimeZone: tutorTz,
      studentTimeZone: studentTz,
      fee: Number(editFee),
      paymentStatus: editPaymentStatus,
      status: editStatus,
      completedAt: editStatus === 'Completed' ? (selectedLesson.completedAt || new Date().toISOString()) : '',
      packageDeduction: editPackageDeduction,
      googleMeetUrl: editMeetUrl.trim(),
      notes: editNotes.trim(),
      updatedAt: new Date().toISOString(),
    };

    console.log('[CalendarView.tsx] saving edited lesson:', updated);
    onUpdateLesson(updated);
    setSelectedLesson(updated);
    setIsEditing(false);
  };

  // Filter lessons
  const filteredLessons = safeLessons.filter((l) => {
    if (!l) return false;
    if (studentFilter !== 'All' && l.studentId !== studentFilter) return false;
    if (paymentFilter !== 'All' && l.paymentStatus !== paymentFilter) return false;
    
    // Status Filter (Upcoming / Finished / Cancelled)
    if (statusFilter === 'Upcoming') {
      if (l.status === 'Cancelled' || isLessonFinished(l)) return false;
    } else if (statusFilter === 'Finished') {
      if (!isLessonFinished(l) || l.status === 'Cancelled') return false;
    } else if (statusFilter === 'Cancelled') {
      if (l.status !== 'Cancelled') return false;
    }
    
    return true;
  });

  // Date cell status calculation for border color coding
  const getDateStatus = (cellDateStr: string, dayLessons: Lesson[]) => {
    if (!dayLessons || dayLessons.length === 0) return 'none';
    const nonCancelled = dayLessons.filter((l) => l.status !== 'Cancelled');
    if (nonCancelled.length === 0) return 'cancelled';
    
    const finishedCount = nonCancelled.filter(isLessonFinished).length;
    if (finishedCount === nonCancelled.length) return 'finished';
    if (finishedCount === 0) return 'upcoming';
    return 'mixed';
  };

  // Month navigation helpers
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handlePrev = () => {
    const d = new Date(currentDate);
    if (calendarMode === 'month') d.setMonth(d.getMonth() - 1);
    else if (calendarMode === 'week') d.setDate(d.getDate() - 7);
    else if (calendarMode === 'day') d.setDate(d.getDate() - 1);
    setCurrentDate(d);
  };

  const handleNext = () => {
    const d = new Date(currentDate);
    if (calendarMode === 'month') d.setMonth(d.getMonth() + 1);
    else if (calendarMode === 'week') d.setDate(d.getDate() + 7);
    else if (calendarMode === 'day') d.setDate(d.getDate() + 1);
    setCurrentDate(d);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Month grid generation
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const totalSlots = Math.ceil((daysInMonth + firstDay) / 7) * 7;

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Calendar Top Controls */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {calendarMode === 'month' && `${monthNames[month]} ${year}`}
              {calendarMode === 'week' && `Week of ${formatShortDate(toDateInputValue(getWeekDays(currentDate)[0]))}`}
              {calendarMode === 'day' && formatDateDisplay(toDateInputValue(currentDate))}
              {calendarMode === 'agenda' && 'All Scheduled Lessons'}
            </h1>
            <p className="text-xs text-slate-500">
              Color-coded calendar with finished vs upcoming lesson status borders.
            </p>
          </div>
        </div>

        {/* View Switchers & Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Prev / Today / Next */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              onClick={handlePrev}
              title="Previous"
              className="p-1.5 rounded-lg hover:bg-white text-slate-700 hover:shadow-2xs transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleToday}
              className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-white rounded-lg transition-all cursor-pointer"
            >
              Today
            </button>
            <button
              onClick={handleNext}
              title="Next"
              className="p-1.5 rounded-lg hover:bg-white text-slate-700 hover:shadow-2xs transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs">
            <button
              onClick={() => setCalendarMode('month')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                calendarMode === 'month' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setCalendarMode('week')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                calendarMode === 'week' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
            <button
              onClick={() => setCalendarMode('day')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                calendarMode === 'day' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
            <button
              onClick={() => setCalendarMode('agenda')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                calendarMode === 'agenda' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Agenda
            </button>
          </div>

          {/* Quick Schedule Button */}
          <button
            onClick={() => onOpenScheduleModal(undefined, toDateInputValue(currentDate))}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Schedule</span>
          </button>
        </div>
      </div>

      {/* Filter & Color Coding Legend Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            {/* Student Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Filter Student:</span>
              <select
                value={studentFilter}
                onChange={(e) => setStudentFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="All">All Students</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Lesson Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Lesson Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilterType)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-800 font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="All">All Lesson Records</option>
                <option value="Upcoming">🔵 Upcoming Only</option>
                <option value="Finished">🟢 Completed Only</option>
                <option value="Cancelled">🔴 Cancelled Only</option>
              </select>
            </div>

            {/* Payment Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Payment:</span>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="All">All Payment Statuses</option>
                <option value="PAID">PAID</option>
                <option value="UNPAID">UNPAID</option>
                <option value="PENDING">PENDING</option>
              </select>
            </div>
          </div>
        </div>

        {/* Date Border Color Coding Legend */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700 flex items-center gap-1">
              <span>Date Border Color Coding:</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            {/* Finished Date Legend */}
            <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-900 px-2.5 py-1 rounded-lg border-2 border-emerald-500">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              <span>Completed Date (Green Border)</span>
            </div>

            {/* Upcoming Date Legend */}
            <div className="flex items-center gap-1.5 bg-indigo-50 text-indigo-900 px-2.5 py-1 rounded-lg border-2 border-indigo-500">
              <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
              <span>Upcoming Date (Blue/Indigo Border)</span>
            </div>

            {/* Mixed Date Legend */}
            <div className="flex items-center gap-1.5 bg-teal-50 text-teal-900 px-2.5 py-1 rounded-lg border-2 border-teal-500">
              <span className="w-2 h-2 rounded-full bg-teal-600"></span>
              <span>Mixed (Done + Upcoming)</span>
            </div>

            {/* Cancelled Date Legend */}
            <div className="flex items-center gap-1.5 bg-rose-50/60 text-rose-900 px-2.5 py-1 rounded-lg border-2 border-dashed border-rose-300">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              <span>Cancelled</span>
            </div>
          </div>
        </div>
      </div>

      {/* MONTH VIEW */}
      {calendarMode === 'month' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          {/* Day Headers */}
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 text-center text-[11px] font-bold uppercase tracking-wider text-slate-600 py-2.5">
            <div>Sun</div>
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
          </div>

          {/* Month Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {Array.from({ length: totalSlots }).map((_, index) => {
              const dayNumber = index - firstDay + 1;
              const isCurrentMonth = dayNumber > 0 && dayNumber <= daysInMonth;
              
              if (!isCurrentMonth) {
                return (
                  <div key={index} className="min-h-[120px] bg-slate-50/40 p-2 text-slate-300">
                    <span className="text-xs font-medium"></span>
                  </div>
                );
              }

              const cellDateStr = `${year}-${(month + 1).toString().padStart(2, '0')}-${dayNumber.toString().padStart(2, '0')}`;
              const dayLessons = filteredLessons.filter((l) => l.date === cellDateStr);
              const isToday = toDateInputValue(new Date()) === cellDateStr;
              const dateStatus = getDateStatus(cellDateStr, dayLessons);

              // Determine border styling for date cell
              let borderStyle = 'border border-slate-100 bg-white hover:bg-slate-50/50';
              let badgeBg = 'text-slate-700 bg-slate-100';

              if (dateStatus === 'finished') {
                borderStyle = 'border-2 border-emerald-500 bg-emerald-50/20 shadow-xs hover:bg-emerald-50/30';
                badgeBg = 'bg-emerald-600 text-white font-bold';
              } else if (dateStatus === 'upcoming') {
                borderStyle = 'border-2 border-indigo-500 bg-indigo-50/20 shadow-xs hover:bg-indigo-50/30';
                badgeBg = 'bg-indigo-600 text-white font-bold';
              } else if (dateStatus === 'mixed') {
                borderStyle = 'border-2 border-teal-500 bg-teal-50/20 shadow-xs hover:bg-teal-50/30';
                badgeBg = 'bg-teal-700 text-white font-bold';
              } else if (dateStatus === 'cancelled') {
                borderStyle = 'border-2 border-dashed border-rose-300 bg-rose-50/15';
                badgeBg = 'bg-rose-100 text-rose-800 font-bold';
              }

              return (
                <div
                  key={index}
                  onClick={() => onOpenScheduleModal(undefined, cellDateStr)}
                  className={`min-h-[120px] p-2.5 transition-all flex flex-col justify-between group cursor-pointer ${borderStyle} ${
                    isToday ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs w-6 h-6 rounded-full flex items-center justify-center ${
                          isToday ? 'bg-indigo-600 text-white font-bold' : badgeBg
                        }`}
                      >
                        {dayNumber}
                      </span>

                      {/* Date Status Tag Pill */}
                      {dateStatus === 'finished' && (
                        <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded border border-emerald-300 flex items-center gap-0.5">
                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                          <span>Finished</span>
                        </span>
                      )}
                      {dateStatus === 'upcoming' && (
                        <span className="text-[9px] font-bold text-indigo-800 bg-indigo-100/90 px-1.5 py-0.5 rounded border border-indigo-300 flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5 text-indigo-600" />
                          <span>Upcoming</span>
                        </span>
                      )}
                      {dateStatus === 'mixed' && (
                        <span className="text-[9px] font-bold text-teal-800 bg-teal-100/90 px-1.5 py-0.5 rounded border border-teal-300">
                          Mixed
                        </span>
                      )}
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenScheduleModal(undefined, cellDateStr);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-indigo-600 hover:text-indigo-900 p-0.5 rounded transition-opacity"
                      title="Schedule on this day"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Lessons list in cell */}
                  <div className="space-y-1.5 mt-1.5 flex-1 overflow-y-auto max-h-[90px] no-scrollbar">
                    {dayLessons.map((lesson) => {
                      const student = students.find((s) => s.id === lesson.studentId);
                      const isFinished = isLessonFinished(lesson);
                      const isCancelled = lesson.status === 'Cancelled';

                      let cardStyle = 'border-2 border-indigo-400 bg-indigo-50 text-indigo-950';
                      let statusBadge = (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-indigo-700 bg-indigo-100 px-1 py-0.2 rounded">
                          <Clock className="w-2 h-2" /> Upcoming
                        </span>
                      );

                      if (isCancelled) {
                        cardStyle = 'border-2 border-slate-300 bg-slate-100/80 text-slate-500 line-through';
                        statusBadge = (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-rose-700 bg-rose-100 px-1 py-0.2 rounded">
                            <X className="w-2 h-2" /> Cancelled
                          </span>
                        );
                      } else if (isFinished) {
                        cardStyle = 'border-2 border-emerald-500 bg-emerald-50 text-emerald-950 shadow-2xs';
                        statusBadge = (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-800 bg-emerald-100 px-1 py-0.2 rounded border border-emerald-300">
                            <CheckCircle2 className="w-2 h-2 text-emerald-600" /> Completed
                          </span>
                        );
                      }

                      return (
                        <div
                          key={lesson.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenLessonDetail(lesson);
                          }}
                          className={`text-[10px] p-1.5 rounded-lg font-medium cursor-pointer transition-all hover:scale-102 hover:shadow-xs ${cardStyle}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold truncate">{student?.name || 'Student'}</span>
                            {statusBadge}
                          </div>
                          <div className="text-[9px] flex items-center justify-between text-slate-600 mt-1">
                            <span>{formatTime12h(lesson.startTime)}</span>
                            <span className={`font-bold px-1 rounded text-[8px] ${
                              lesson.paymentStatus === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {lesson.paymentStatus}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {calendarMode === 'week' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="grid grid-cols-7 divide-x divide-slate-200">
            {getWeekDays(currentDate).map((dayDate, idx) => {
              const dateStr = toDateInputValue(dayDate);
              const dayLessons = filteredLessons.filter((l) => l.date === dateStr);
              const isToday = toDateInputValue(new Date()) === dateStr;
              const dateStatus = getDateStatus(dateStr, dayLessons);

              let headerBorder = 'border-b border-slate-200';
              let headerBg = isToday ? 'bg-indigo-50/80 text-indigo-900' : 'bg-slate-50 text-slate-700';

              if (dateStatus === 'finished') {
                headerBg = 'bg-emerald-50 text-emerald-950 border-b-2 border-emerald-500';
              } else if (dateStatus === 'upcoming') {
                headerBg = 'bg-indigo-50 text-indigo-950 border-b-2 border-indigo-500';
              } else if (dateStatus === 'mixed') {
                headerBg = 'bg-teal-50 text-teal-950 border-b-2 border-teal-500';
              }

              return (
                <div key={idx} className={`min-h-[440px] flex flex-col ${
                  dateStatus === 'finished' ? 'bg-emerald-50/10' : dateStatus === 'upcoming' ? 'bg-indigo-50/10' : 'bg-white'
                }`}>
                  {/* Day Header */}
                  <div className={`p-3 text-center ${headerBg} ${headerBorder}`}>
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                      {dayDate.toLocaleDateString('en-US', { weekday: 'short' })}
                    </div>
                    <div
                      className={`text-base font-bold mx-auto w-7 h-7 rounded-full flex items-center justify-center mt-1 ${
                        isToday ? 'bg-indigo-600 text-white' : dateStatus === 'finished' ? 'bg-emerald-600 text-white' : dateStatus === 'upcoming' ? 'bg-indigo-600 text-white' : 'text-slate-900'
                      }`}
                    >
                      {dayDate.getDate()}
                    </div>

                    {/* Status Subtitle */}
                    {dateStatus === 'finished' && (
                      <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-full mt-1 inline-block border border-emerald-300">
                        Finished
                      </span>
                    )}
                    {dateStatus === 'upcoming' && (
                      <span className="text-[9px] font-bold text-indigo-800 bg-indigo-100 px-1.5 py-0.5 rounded-full mt-1 inline-block border border-indigo-300">
                        Upcoming
                      </span>
                    )}
                  </div>

                  {/* Lessons list for day */}
                  <div className="p-2 space-y-2 flex-1">
                    {dayLessons.map((lesson) => {
                      const student = students.find((s) => s.id === lesson.studentId);
                      const isFinished = isLessonFinished(lesson);
                      const isCancelled = lesson.status === 'Cancelled';

                      let cardStyle = 'border-2 border-indigo-500 bg-indigo-50 text-indigo-950 shadow-2xs';
                      if (isCancelled) {
                        cardStyle = 'border-2 border-slate-300 bg-slate-100 text-slate-500 line-through';
                      } else if (isFinished) {
                        cardStyle = 'border-2 border-emerald-500 bg-emerald-50 text-emerald-950 shadow-2xs';
                      }

                      return (
                        <div
                          key={lesson.id}
                          onClick={() => handleOpenLessonDetail(lesson)}
                          className={`p-2.5 rounded-xl text-xs cursor-pointer hover:shadow-xs transition-all ${cardStyle}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold truncate">{student?.name}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              {!isCancelled && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onToggleLessonCompletion) {
                                      onToggleLessonCompletion(lesson.id);
                                    } else {
                                      const nextStatus: LessonStatus = lesson.status === 'Completed' ? 'Scheduled' : 'Completed';
                                      onUpdateLesson({
                                        ...lesson,
                                        status: nextStatus,
                                        completedAt: nextStatus === 'Completed' ? (lesson.completedAt || new Date().toISOString()) : '',
                                        updatedAt: new Date().toISOString(),
                                      });
                                    }
                                  }}
                                  title={isFinished ? "Completed (Click to reopen)" : "Mark as Completed"}
                                  className={`p-0.5 rounded transition-all cursor-pointer ${
                                    isFinished
                                      ? 'text-emerald-700 bg-emerald-100 hover:bg-emerald-200'
                                      : 'text-slate-400 hover:text-emerald-700 hover:bg-emerald-50'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isFinished && !isCancelled && (
                                <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-300">
                                  ✓ Done
                                </span>
                              )}
                              {!isFinished && !isCancelled && (
                                <span className="text-[9px] font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                                  ⏱ Upcoming
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 truncate">{lesson.title}</div>
                          <div className="text-[10px] font-bold text-slate-900 mt-1 flex items-center justify-between">
                            <span>{formatTime12h(lesson.startTime)} ({lesson.duration}h)</span>
                            <span className={`px-1 rounded text-[9px] ${
                              lesson.paymentStatus === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {lesson.paymentStatus}
                            </span>
                          </div>
                          {lesson.googleMeetUrl && (
                            <span className="inline-flex items-center gap-1 text-[9px] bg-white/80 px-1.5 py-0.5 rounded font-semibold text-blue-700 mt-1.5 border border-blue-200">
                              <Video className="w-2.5 h-2.5" />
                              Meet
                            </span>
                          )}
                        </div>
                      );
                    })}

                    <button
                      onClick={() => onOpenScheduleModal(undefined, dateStr)}
                      className="w-full py-1.5 rounded-lg border border-dashed border-slate-200 text-[11px] text-slate-400 hover:text-indigo-600 hover:border-indigo-300 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {calendarMode === 'day' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {formatDateDisplay(toDateInputValue(currentDate))}
              </h2>
              <p className="text-xs text-slate-500">Daily lesson agenda and timing with finished vs upcoming borders</p>
            </div>
            <button
              onClick={() => onOpenScheduleModal(undefined, toDateInputValue(currentDate))}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Schedule on this Day</span>
            </button>
          </div>

          <div className="space-y-3">
            {filteredLessons.filter((l) => l.date === toDateInputValue(currentDate)).length > 0 ? (
              filteredLessons
                .filter((l) => l.date === toDateInputValue(currentDate))
                .sort((a, b) => a.startTime.localeCompare(b.startTime))
                .map((lesson) => {
                  const student = students.find((s) => s.id === lesson.studentId);
                  const isFinished = isLessonFinished(lesson);
                  const isCancelled = lesson.status === 'Cancelled';

                  let borderClass = 'border-2 border-indigo-400 bg-indigo-50/40';
                  if (isCancelled) {
                    borderClass = 'border-2 border-slate-300 bg-slate-50 opacity-75';
                  } else if (isFinished) {
                    borderClass = 'border-2 border-emerald-500 bg-emerald-50/40';
                  }

                  return (
                    <div
                      key={lesson.id}
                      onClick={() => handleOpenLessonDetail(lesson)}
                      className={`p-4 rounded-xl transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer hover:shadow-xs ${borderClass}`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900">{student?.name}</span>
                          <span className="text-xs px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                            {student?.grade}
                          </span>
                          
                          {/* Finished vs Upcoming Status Tag */}
                          {isFinished && !isCancelled && (
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-600 text-white flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Completed</span>
                            </span>
                          )}
                          {!isFinished && !isCancelled && (
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-indigo-600 text-white flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>Upcoming</span>
                            </span>
                          )}
                          {isCancelled && (
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-rose-600 text-white">
                              Cancelled
                            </span>
                          )}

                          <span
                            className={`text-xs px-2 py-0.5 rounded font-bold ${
                              lesson.paymentStatus === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {lesson.paymentStatus}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-800">{lesson.title}</h4>
                        <div className="text-xs text-indigo-700 font-bold flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-indigo-600" />
                          <span>
                            {formatTime12h(lesson.startTime)} – {formatEndTime(lesson.startTime, lesson.duration)} ({lesson.duration} hr)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onToggleLessonCompletion) {
                              onToggleLessonCompletion(lesson.id);
                            } else {
                              const nextStatus: LessonStatus = lesson.status === 'Completed' ? 'Scheduled' : 'Completed';
                              onUpdateLesson({
                                ...lesson,
                                status: nextStatus,
                                completedAt: nextStatus === 'Completed' ? (lesson.completedAt || new Date().toISOString()) : '',
                                updatedAt: new Date().toISOString(),
                              });
                            }
                          }}
                          title={lesson.status === 'Completed' ? 'Mark as Scheduled' : 'Mark Completed'}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                            lesson.status === 'Completed'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{lesson.status === 'Completed' ? 'Done' : 'Mark Done'}</span>
                        </button>
                        {lesson.googleMeetUrl && (
                          <a
                            href={lesson.googleMeetUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border border-indigo-200"
                          >
                            <Video className="w-3.5 h-3.5 text-blue-600" />
                            <span>Open Meet</span>
                          </a>
                        )}
                        <button
                          onClick={() => handleOpenLessonDetail(lesson)}
                          className="bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Manage
                        </button>
                      </div>
                    </div>
                  );
                })
            ) : (
              <div className="text-center py-12 text-slate-500 text-sm">
                No lessons scheduled on this day.
              </div>
            )}
          </div>
        </div>
      )}

      {/* AGENDA VIEW */}
      {calendarMode === 'agenda' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filteredLessons
              .sort((a, b) => (a.date + ' ' + a.startTime).localeCompare(b.date + ' ' + b.startTime))
              .map((lesson) => {
                const student = students.find((s) => s.id === lesson.studentId);
                const isFinished = isLessonFinished(lesson);
                const isCancelled = lesson.status === 'Cancelled';

                let borderAccent = 'border-l-4 border-l-indigo-500';
                if (isCancelled) borderAccent = 'border-l-4 border-l-slate-300';
                else if (isFinished) borderAccent = 'border-l-4 border-l-emerald-500 bg-emerald-50/10';

                return (
                  <div
                    key={lesson.id}
                    onClick={() => handleOpenLessonDetail(lesson)}
                    className={`p-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer ${borderAccent}`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-indigo-700">
                          {formatDateDisplay(lesson.date)}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="text-xs font-bold text-slate-800">
                          {formatTime12h(lesson.startTime)} ({lesson.duration} hr)
                        </span>

                        {isFinished && !isCancelled && (
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300 flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                            <span>Completed</span>
                          </span>
                        )}
                        {!isFinished && !isCancelled && (
                          <span className="text-[10px] font-bold text-indigo-800 bg-indigo-100 px-2 py-0.5 rounded border border-indigo-300 flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5 text-indigo-600" />
                            <span>Upcoming</span>
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-slate-900 text-sm">{student?.name} — {lesson.title}</div>
                      <div className="text-xs text-slate-500">
                        Fee: {settings.currency}{lesson.fee} • {lesson.packageDeduction ? 'Package Deducted' : 'Standalone'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onToggleLessonCompletion) {
                            onToggleLessonCompletion(lesson.id);
                          } else {
                            const nextStatus: LessonStatus = lesson.status === 'Completed' ? 'Scheduled' : 'Completed';
                            onUpdateLesson({
                              ...lesson,
                              status: nextStatus,
                              completedAt: nextStatus === 'Completed' ? (lesson.completedAt || new Date().toISOString()) : '',
                              updatedAt: new Date().toISOString(),
                            });
                          }
                        }}
                        title={lesson.status === 'Completed' ? 'Mark as Scheduled' : 'Mark Completed'}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                          lesson.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lesson.status === 'Completed' ? 'Done' : 'Mark Done'}</span>
                      </button>

                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                          lesson.paymentStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {lesson.paymentStatus}
                      </span>
                      {lesson.googleMeetUrl && (
                        <a
                          href={lesson.googleMeetUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg border border-blue-200"
                          title="Open Google Meet"
                        >
                          <Video className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Lesson Details / Reschedule Modal */}
      {selectedLesson && (() => {
        const modalStudent = students.find((s) => s.id === selectedLesson.studentId);
        const tutorTz = settings.timezone || 'Asia/Manila';
        const studentTz = modalStudent?.timeZone || selectedLesson.studentTimeZone || 'Asia/Dubai';
        const studentLocation = formatStudentLocation(modalStudent?.country, modalStudent?.city);
        const isFinished = isLessonFinished(selectedLesson);
        
        let startUtc = selectedLesson.startUtc;
        if (!startUtc) {
          startUtc = zonedTimeToUtc(selectedLesson.date, selectedLesson.startTime, selectedLesson.tutorTimeZone || tutorTz);
        }
        const studentZoned = formatUtcInTimeZone(startUtc, selectedLesson.duration, studentTz);
        const tutorZoned = formatUtcInTimeZone(startUtc, selectedLesson.duration, tutorTz);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-white">
                    {isEditing ? 'Reschedule / Edit Lesson' : 'Lesson Details'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {modalStudent?.name} • {selectedLesson.calendarEventId || 'TutorFlow Session'}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedLesson(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isEditing ? (
                <form onSubmit={handleSaveLessonEdit} className="p-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Date (Reschedule)
                      </label>
                      <input
                        type="date"
                        required
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Start Time ({getTimeZoneFriendlyName(tutorTz)})
                      </label>
                      <input
                        type="time"
                        required
                        value={editStartTime}
                        onChange={(e) => setEditStartTime(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Duration (Hours)
                      </label>
                      <select
                        value={editDuration}
                        onChange={(e) => setEditDuration(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value={0.5}>0.5 hr (30 mins)</option>
                        <option value={1.0}>1.0 hr (60 mins)</option>
                        <option value={1.5}>1.5 hrs (90 mins)</option>
                        <option value={2.0}>2.0 hrs</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Fee ({settings.currency})
                      </label>
                      <input
                        type="number"
                        value={editFee}
                        onChange={(e) => setEditFee(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Payment Status
                      </label>
                      <select
                        value={editPaymentStatus}
                        onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="PAID">PAID</option>
                        <option value="UNPAID">UNPAID</option>
                        <option value="PENDING">PENDING</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                        Lesson Status
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as LessonStatus)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="Scheduled">Scheduled (Upcoming)</option>
                        <option value="Completed">Completed (Finished)</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="edit-pkg-deduct"
                      checked={editPackageDeduction}
                      onChange={(e) => setEditPackageDeduction(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    <label htmlFor="edit-pkg-deduct" className="text-xs text-slate-700 font-medium">
                      Package deduction active ({editDuration} hour)
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Google Meet Editor & Regenerate */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                        Google Meet Link
                      </label>
                      <button
                        type="button"
                        onClick={handleRegenerateGoogleMeet}
                        disabled={isRegeneratingMeet}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isRegeneratingMeet ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Generating from Google...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3 h-3" />
                            <span>Generate Real Meet via API</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="relative">
                      <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="url"
                        value={editMeetUrl}
                        onChange={(e) => setEditMeetUrl(e.target.value)}
                        placeholder="https://meet.google.com/xxx-yyyy-zzz"
                        className="w-full pl-8 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    {meetError && (
                      <p className="text-[11px] text-rose-600 font-medium">{meetError}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2 rounded-xl text-sm transition-all shadow-sm cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-6 space-y-5">
                  {/* Information Card */}
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Topic / Title</span>
                        <h4 className="font-bold text-base text-slate-900">{selectedLesson.title}</h4>
                      </div>
                      <div>
                        {isFinished ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Completed Lesson
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold border border-indigo-300">
                            <Clock className="w-3.5 h-3.5 text-indigo-600" />
                            Upcoming Lesson
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dual Timezone Breakdown */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3 rounded-xl border border-slate-200">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">
                          🇵🇭 Tutor Time (Manila)
                        </span>
                        <div className="text-xs font-bold text-slate-900">{tutorZoned.dateStr}</div>
                        <div className="text-xs font-semibold text-indigo-900">{tutorZoned.timeStr} – {tutorZoned.endTimeStr}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{tutorTz}</div>
                      </div>

                      <div className="space-y-0.5 border-t sm:border-t-0 sm:border-l border-slate-100 sm:pl-3 pt-2 sm:pt-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                          📍 Student ({studentLocation})
                        </span>
                        <div className="text-xs font-bold text-slate-900">{studentZoned.dateStr}</div>
                        <div className="text-xs font-semibold text-emerald-900">{studentZoned.timeStr} – {studentZoned.endTimeStr}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{studentTz}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <span className="text-slate-500 block">Duration</span>
                        <strong className="text-slate-900">{selectedLesson.duration} hour(s)</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Fee & Payment</span>
                        <strong className="text-slate-900">{settings.currency}{selectedLesson.fee}</strong> ({selectedLesson.paymentStatus})
                      </div>
                      <div>
                        <span className="text-slate-500 block">Lesson Status</span>
                        <strong className="text-slate-900">{selectedLesson.status}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Package Deduction</span>
                        <strong className="text-slate-900">{selectedLesson.packageDeduction ? 'Yes' : 'No'}</strong>
                      </div>
                    </div>

                    {selectedLesson.notes && (
                      <div className="pt-2 border-t border-slate-200 text-xs">
                        <span className="text-slate-500 block font-medium">Notes:</span>
                        <p className="text-slate-700 italic mt-0.5">{selectedLesson.notes}</p>
                      </div>
                    )}
                  </div>

                  {/* Google Meet Link Status & Actions */}
                  {selectedLesson.googleMeetUrl ? (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Video className="w-5 h-5 text-blue-600 shrink-0" />
                        <div>
                          <span className="font-bold text-xs text-blue-900 block">Google Meet Conference</span>
                          <span className="text-[11px] text-blue-700 font-mono truncate block max-w-xs">
                            {selectedLesson.googleMeetUrl}
                          </span>
                        </div>
                      </div>
                      <a
                        href={selectedLesson.googleMeetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3.5 py-2 rounded-lg transition-colors shrink-0"
                      >
                        Join Meet
                      </a>
                    </div>
                  ) : (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Video className="w-5 h-5 text-slate-400 shrink-0" />
                        <div>
                          <span className="font-bold text-xs text-slate-700 block">Google Meet</span>
                          <span className="text-[11px] text-slate-500">Meeting link not attached yet</span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setIsEditing(true);
                        }}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs px-3 py-1.5 rounded-lg border border-indigo-200 transition-colors cursor-pointer"
                      >
                        + Add Meet Link
                      </button>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const isCurrentlyDone = selectedLesson.status === 'Completed';
                          const nextStatus: LessonStatus = isCurrentlyDone ? 'Scheduled' : 'Completed';
                          const nowIso = new Date().toISOString();
                          if (onToggleLessonCompletion) {
                            onToggleLessonCompletion(selectedLesson.id);
                          } else {
                            onUpdateLesson({
                              ...selectedLesson,
                              status: nextStatus,
                              completedAt: nextStatus === 'Completed' ? (selectedLesson.completedAt || nowIso) : '',
                              updatedAt: nowIso,
                            });
                          }
                          setSelectedLesson({
                            ...selectedLesson,
                            status: nextStatus,
                            completedAt: nextStatus === 'Completed' ? (selectedLesson.completedAt || nowIso) : '',
                            updatedAt: nowIso,
                          });
                        }}
                        className={`text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer border ${
                          selectedLesson.status === 'Completed'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{selectedLesson.status === 'Completed' ? 'Completed ✓ (Reopen)' : 'Mark Completed'}</span>
                      </button>

                      <button
                        onClick={() => setIsEditing(true)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Reschedule / Edit</span>
                      </button>

                      <button
                        onClick={() => {
                          const template = { ...selectedLesson };
                          setSelectedLesson(null);
                          onOpenScheduleModal(template.studentId, undefined, template);
                        }}
                        className="bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                        title="Copy this lesson details to schedule recurring sessions or multiple dates"
                      >
                        <Copy className="w-3.5 h-3.5 text-purple-600" />
                        <span>Copy / Repeat</span>
                      </button>

                      {modalStudent && (
                        <button
                          onClick={() => {
                            setSelectedLesson(null);
                            onSelectStudentForPortal(modalStudent.id);
                          }}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Student Portal</span>
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => setIsCancellingLesson(true)}
                      className="text-rose-600 hover:text-rose-800 text-xs font-semibold px-2 py-1.5 cursor-pointer"
                    >
                      Cancel Lesson
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Cancel Lesson Modal */}
      {isCancellingLesson && selectedLesson && (
        <CancelLessonModal
          isOpen={true}
          lesson={selectedLesson}
          student={students.find((s) => s.id === selectedLesson.studentId)}
          settings={settings}
          onClose={() => setIsCancellingLesson(false)}
          onConfirmCancel={(lessonId, reason, refundPackage) => {
            onCancelLesson(lessonId, reason, refundPackage);
            setIsCancellingLesson(false);
            setSelectedLesson(null);
          }}
        />
      )}

    </div>
  );
};
