import React, { useState } from 'react';
import { 
  BookOpen, 
  Search, 
  Video, 
  CheckCircle2, 
  Clock, 
  Calendar as CalendarIcon, 
  Filter, 
  PlusCircle, 
  ExternalLink,
  ChevronDown,
  Copy
} from 'lucide-react';
import { Lesson, Student, AppSettings, PaymentStatus, LessonStatus } from '../types';
import { formatDateDisplay, formatTime12h, formatEndTime } from '../utils/calendar';
import { formatStudentLocation } from '../utils/locations';

interface LessonsListViewProps {
  lessons?: Lesson[];
  students?: Student[];
  settings: AppSettings;
  onOpenScheduleModal: (studentId?: string, date?: string, templateLesson?: Lesson) => void;
  onUpdatePaymentStatus: (lessonId: string, status: PaymentStatus) => void;
  onToggleLessonCompletion: (lessonId: string) => void;
  onSelectStudentForPortal: (studentId: string) => void;
}

export const LessonsListView: React.FC<LessonsListViewProps> = ({
  lessons = [],
  students = [],
  settings,
  onOpenScheduleModal,
  onUpdatePaymentStatus,
  onToggleLessonCompletion,
  onSelectStudentForPortal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<string>('All');
  const [studentFilter, setStudentFilter] = useState<string>('All');

  const safeLessons = lessons || [];
  const safeStudents = students || [];

  const filteredLessons = safeLessons
    .filter((l) => {
      if (!l) return false;
      if (statusFilter !== 'All' && l.status !== statusFilter) return false;
      if (paymentFilter !== 'All' && l.paymentStatus !== paymentFilter) return false;
      if (studentFilter !== 'All' && l.studentId !== studentFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const student = safeStudents.find((s) => s && s.id === l.studentId);
        return (
          (l.title || '').toLowerCase().includes(q) ||
          (l.notes || '').toLowerCase().includes(q) ||
          (student?.name || '').toLowerCase().includes(q) ||
          (student?.subject || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => ((b.date || '') + ' ' + (b.startTime || '')).localeCompare((a.date || '') + ' ' + (a.startTime || '')));

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <span>Lessons Log & History</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete record of all Math lessons, Google Meet conferences, and manual payment tracking.
          </p>
        </div>

        <button
          onClick={() => onOpenScheduleModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98"
        >
          <PlusCircle className="w-4 h-4" />
          <span>+ Schedule Lesson</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topic, student, or notes..."
            className="w-full pl-9 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Student:</span>
            <select
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">All Students</option>
              {safeStudents.filter((s) => s && s.status === 'Active').map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Payment:</span>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">All Payment</option>
              <option value="PAID">PAID</option>
              <option value="UNPAID">UNPAID</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">All Statuses</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">Date & Time</th>
                <th className="px-5 py-3.5">Student</th>
                <th className="px-5 py-3.5">Topic</th>
                <th className="px-5 py-3.5">Duration</th>
                <th className="px-5 py-3.5">Fee & Package</th>
                <th className="px-5 py-3.5">Payment</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Google Meet</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLessons.map((lesson) => {
                const student = students.find((s) => s.id === lesson.studentId);
                return (
                  <tr key={lesson.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{formatDateDisplay(lesson.date)}</div>
                      <div className="text-indigo-600 font-medium">
                        {formatTime12h(lesson.startTime)} – {formatEndTime(lesson.startTime, lesson.duration)}
                      </div>
                    </td>

                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{student?.name || 'Unknown Student'}</div>
                      <div className="text-slate-500 text-[11px] flex items-center gap-1">
                        <span>{student?.grade}</span>
                        {student?.country && (
                          <>
                            <span>•</span>
                            <span>{formatStudentLocation(student.country, student.city)}</span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 max-w-xs">
                      <div className="font-medium text-slate-900 line-clamp-1">{lesson.title}</div>
                      {lesson.notes && <p className="text-[11px] text-slate-400 truncate mt-0.5">{lesson.notes}</p>}
                    </td>

                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className="font-bold text-slate-800">{lesson.duration} hr</span>
                    </td>

                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{settings.currency}{lesson.fee}</div>
                      <span className="text-[10px] text-slate-500 block">
                        {lesson.packageDeduction ? '✓ Hour deducted' : 'Standalone'}
                      </span>
                    </td>

                    <td className="px-5 py-4 whitespace-nowrap">
                      <select
                        value={lesson.paymentStatus}
                        onChange={(e) => onUpdatePaymentStatus(lesson.id, e.target.value as PaymentStatus)}
                        className={`text-xs font-bold rounded-lg px-2.5 py-1 border cursor-pointer ${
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

                    <td className="px-5 py-4 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          lesson.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : lesson.status === 'Cancelled'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {lesson.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 whitespace-nowrap">
                      {lesson.googleMeetUrl ? (
                        <a
                          href={lesson.googleMeetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold px-2.5 py-1 rounded-lg border border-indigo-200"
                        >
                          <Video className="w-3 h-3 text-blue-600" />
                          <span>Meet</span>
                        </a>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onOpenScheduleModal(lesson.studentId, undefined, lesson)}
                          title="Copy / Repeat this schedule to new dates"
                          className="p-1.5 text-slate-400 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onToggleLessonCompletion(lesson.id)}
                          title={lesson.status === 'Completed' ? 'Mark Scheduled' : 'Mark Completed'}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            lesson.status === 'Completed'
                              ? 'text-emerald-700 bg-emerald-50'
                              : 'text-slate-400 hover:text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        {student && (
                          <button
                            onClick={() => onSelectStudentForPortal(student.id)}
                            title="Open Student Portal"
                            className="p-1.5 text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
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

        {filteredLessons.length === 0 && (
          <div className="p-12 text-center text-slate-500 text-sm">
            No lessons match your filter criteria.
          </div>
        )}
      </div>
    </div>
  );
};
