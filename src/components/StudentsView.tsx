import React, { useState, useMemo } from 'react';
import { 
  Users, 
  Search, 
  PlusCircle, 
  ExternalLink, 
  Copy, 
  Check, 
  CheckCircle2, 
  Calendar as CalendarIcon, 
  Package as PackageIcon, 
  Edit3, 
  Archive, 
  RefreshCw, 
  Key, 
  BookOpen, 
  GraduationCap,
  Clock,
  ChevronRight,
  AlertCircle,
  X,
  Sparkles,
  ShieldCheck,
  MapPin,
  Globe,
  TrendingUp,
  Award,
  FileSpreadsheet,
  Target,
  AlertTriangle
} from 'lucide-react';
import { Student, LessonPackage, Lesson, AppSettings, StudentStatus, StudentProgressReport } from '../types';
import { formatDateDisplay, formatTime12h } from '../utils/calendar';
import { formatStudentLocation } from '../utils/locations';
import { StudentProgressManager } from './StudentProgressManager';
import { TopicScoreExplorerModal } from './TopicScoreExplorerModal';
import { getScoreRating, getStudentTeacherFocusNote } from '../utils/progress';
import { syncPackageBalances } from '../utils/storage';

interface StudentsViewProps {
  students?: Student[];
  packages?: LessonPackage[];
  lessons?: Lesson[];
  progressReports?: StudentProgressReport[];
  settings: AppSettings;
  onOpenAddStudentModal: () => void;
  onOpenEditStudentModal: (student: Student) => void;
  onOpenPackageModal: (studentId: string) => void;
  onOpenScheduleModal: (studentId: string) => void;
  onSelectStudentForPortal: (studentId: string) => void;
  onArchiveStudent: (studentId: string, archive: boolean) => void;
  onRegenerateToken: (studentId: string) => void;
  onToggleLessonCompletion?: (lessonId: string) => void;
  onSaveProgressReport?: (report: StudentProgressReport) => void;
  onDeleteProgressReport?: (reportId: string) => void;
  onUpdateStudentSubjects?: (studentId: string, subjects: string[]) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students = [],
  packages = [],
  lessons = [],
  progressReports = [],
  settings,
  onOpenAddStudentModal,
  onOpenEditStudentModal,
  onOpenPackageModal,
  onOpenScheduleModal,
  onSelectStudentForPortal,
  onArchiveStudent,
  onRegenerateToken,
  onToggleLessonCompletion,
  onSaveProgressReport,
  onDeleteProgressReport,
  onUpdateStudentSubjects,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Archived' | 'Needs Focus'>('Active');
  const [gradeFilter, setGradeFilter] = useState<string>('All');
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);
  
  // Student detail modal state
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [progressStudent, setProgressStudent] = useState<Student | null>(null);
  const [isTopicExplorerOpen, setIsTopicExplorerOpen] = useState(false);
  const [topicExplorerInitialQuery, setTopicExplorerInitialQuery] = useState('');

  const safeStudents = students || [];
  const safePackages = packages || [];
  const safeLessons = lessons || [];
  const safeReports = progressReports || [];

  const needsFocusCount = safeStudents.filter(
    (s) => s && s.status === 'Active' && getStudentTeacherFocusNote(s, safeReports).hasLowScores
  ).length;

  // Number of topic assessment records matching the active student search query
  const matchingTopicCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || q.length < 2) return 0;
    let count = 0;
    for (const r of safeReports) {
      if (!r || !r.topics) continue;
      for (const t of r.topics) {
        if ((t.topicName || '').toLowerCase().includes(q)) {
          count++;
        }
      }
    }
    return count;
  }, [searchQuery, safeReports]);

  // Filter students
  const filteredStudents = safeStudents.filter((s) => {
    if (!s) return false;
    if (statusFilter === 'Active' && s.status !== 'Active') return false;
    if (statusFilter === 'Archived' && s.status !== 'Archived') return false;
    if (statusFilter === 'Needs Focus') {
      if (s.status !== 'Active') return false;
      const note = getStudentTeacherFocusNote(s, safeReports);
      if (!note.hasLowScores) return false;
    }
    if (gradeFilter !== 'All' && !(s.grade || '').toLowerCase().includes(gradeFilter.toLowerCase())) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const subjectMatch = s.subjects ? s.subjects.some((sub) => sub.toLowerCase().includes(q)) : (s.subject || '').toLowerCase().includes(q);
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        subjectMatch ||
        (s.grade || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCopyLink = (token: string, studentId: string) => {
    console.log('[StudentsView.tsx] handleCopyLink triggered for studentId:', studentId);
    const url = `${window.location.origin}/student/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedTokenId(studentId);
    setTimeout(() => setCopiedTokenId(null), 3000);
  };

  const getStudentStats = (studentId: string) => {
    const studentPkgs = safePackages.filter((p) => p && p.studentId === studentId);
    const totalPurchased = studentPkgs.reduce((acc, p) => acc + Number(p.totalHours || 0), 0);

    const studentLessons = safeLessons.filter((l) => l && l.studentId === studentId);
    const completedLessonsList = studentLessons.filter(
      (l) => l && l.status === 'Completed' && l.packageDeduction !== false
    );
    const totalUsed = completedLessonsList.reduce(
      (acc, l) => acc + (Number(l.duration) > 0 ? Number(l.duration) : 1),
      0
    );
    const remaining = Math.max(0, totalPurchased - totalUsed);

    const completedLessons = completedLessonsList.length;
    const upcomingLessons = studentLessons.filter((l) => l && l.status === 'Scheduled').length;

    return {
      packages: studentPkgs,
      totalPurchased,
      totalUsed,
      remaining,
      completedLessons,
      upcomingLessons,
      allLessons: studentLessons,
    };
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header & Search Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>Student Management & Packages</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your private Math students, assign hour bundles, track remaining balance, and generate secure portal links.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTopicExplorerInitialQuery('');
              setIsTopicExplorerOpen(true);
            }}
            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold px-3.5 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-2xs transition-all active:scale-98 cursor-pointer"
            title="Search a topic to reveal student scores across all exams"
          >
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <span>Topic Progress Tracker</span>
          </button>

          <button
            id="btn-add-student-view"
            onClick={onOpenAddStudentModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Add Student</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search students by name, email, subject, or grade..."
            className="w-full pl-9 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs">
            <button
              onClick={() => setStatusFilter('Active')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                statusFilter === 'Active' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active ({safeStudents.filter((s) => s && s.status === 'Active').length})
            </button>
            <button
              onClick={() => setStatusFilter('Needs Focus')}
              className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                statusFilter === 'Needs Focus' 
                  ? 'bg-amber-500 text-white font-bold shadow-2xs' 
                  : needsFocusCount > 0
                  ? 'text-amber-800 hover:bg-amber-100 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Needs Focus</span>
              {needsFocusCount > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  statusFilter === 'Needs Focus' ? 'bg-white text-amber-800' : 'bg-amber-200 text-amber-950'
                }`}>
                  {needsFocusCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setStatusFilter('Archived')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                statusFilter === 'Archived' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Archived ({safeStudents.filter((s) => s && s.status === 'Archived').length})
            </button>
            <button
              onClick={() => setStatusFilter('All')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                statusFilter === 'All' ? 'bg-white text-indigo-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({safeStudents.length})
            </button>
          </div>
        </div>
      </div>

      {/* Topic matching hint banner */}
      {searchQuery.trim().length >= 2 && matchingTopicCount > 0 && (
        <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2 text-indigo-950 font-medium">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              Found <strong>{matchingTopicCount} topic assessment record{matchingTopicCount === 1 ? '' : 's'}</strong> matching <strong>"{searchQuery}"</strong> across your students' progress reports.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTopicExplorerInitialQuery(searchQuery);
              setIsTopicExplorerOpen(true);
            }}
            className="font-bold text-indigo-700 hover:text-indigo-900 bg-white border border-indigo-300 px-3 py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
            <span>Reveal All Students' Exam Scores</span>
          </button>
        </div>
      )}

      {/* Student Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filteredStudents.map((student) => {
          const stats = getStudentStats(student.id);
          const percentUsed = stats.totalPurchased > 0 
            ? Math.min(100, Math.round((stats.totalUsed / stats.totalPurchased) * 100))
            : 0;

          return (
            <div
              key={student.id}
              className={`bg-white rounded-2xl p-5 border shadow-2xs transition-all space-y-4 ${
                student.status === 'Archived' ? 'border-slate-300 opacity-75' : 'border-slate-200 hover:border-indigo-300 hover:shadow-xs'
              }`}
            >
              {/* Card Header: Student details */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{student.name}</h3>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        student.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {student.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-600">
                    <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                      {student.grade}
                    </span>
                    <span>•</span>
                    <span className="font-medium text-slate-800">{student.subject}</span>
                  </div>
                  
                  {/* Location & Timezone Indicator */}
                  <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-600">
                    <span className="font-medium text-slate-800 flex items-center gap-1 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                      <MapPin className="w-3 h-3 text-indigo-600 shrink-0" />
                      <span>{formatStudentLocation(student.country, student.city)}</span>
                    </span>
                    <span className="font-mono text-[10px] text-indigo-700 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                      {student.timeZone || 'Asia/Manila'}
                    </span>
                  </div>

                  {student.email && (
                    <p className="text-xs text-slate-400 mt-1">{student.email}</p>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onOpenEditStudentModal(student)}
                    title="Edit Student Profile"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onArchiveStudent(student.id, student.status === 'Active')}
                    title={student.status === 'Active' ? 'Archive Student' : 'Restore Student'}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Package Progress & Balance Bar */}
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <PackageIcon className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Package Hours Balance</span>
                  </span>
                  <span className="font-bold">
                    <strong className={stats.remaining > 0 ? 'text-emerald-700 text-sm' : 'text-rose-600 text-sm'}>
                      {stats.remaining} hrs
                    </strong>{' '}
                    <span className="text-slate-500 font-normal">remaining</span>
                  </span>
                </div>

                {/* Visual Progress Bar */}
                <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      stats.remaining === 0
                        ? 'bg-rose-500'
                        : stats.remaining <= 1
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{
                      width: stats.totalPurchased > 0 ? `${(stats.remaining / stats.totalPurchased) * 100}%` : '0%',
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                  <span>Purchased: <strong>{stats.totalPurchased} hrs</strong></span>
                  <span>Used: <strong>{stats.totalUsed} hrs</strong></span>
                  <span>{stats.packages.length} package(s)</span>
                </div>
              </div>

              {/* Academic Progress & Multi-Subject Card */}
              {(() => {
                const studentReports = safeReports.filter((r) => r && r.studentId === student.id);
                const latestReport = studentReports[0];
                const studentSubjects = student.subjects && student.subjects.length > 0 
                  ? student.subjects 
                  : [student.subject || 'Mathematics'];

                return (
                  <div className="bg-emerald-50/50 rounded-xl p-3.5 border border-emerald-200/80 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Academic Progress & Reports</span>
                      </span>
                      <button
                        onClick={() => setProgressStudent(student)}
                        className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                      >
                        + Manage
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-600 pt-0.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        {studentSubjects.slice(0, 3).map((sub) => (
                          <span key={sub} className="bg-white text-emerald-800 font-semibold px-2 py-0.5 rounded border border-emerald-200 text-[10px]">
                            {sub}
                          </span>
                        ))}
                        {studentSubjects.length > 3 && (
                          <span className="text-[10px] text-slate-400">+{studentSubjects.length - 3} more</span>
                        )}
                      </div>

                      {latestReport?.overallAverage !== undefined ? (
                        <div className="flex items-center gap-1">
                          <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded font-mono ${getScoreRating(latestReport.overallAverage).badgeClass}`}>
                            {latestReport.overallAverage}%
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium">Avg</span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">
                          {studentReports.length} report(s)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Teacher Focus Note - Low Scores from Last 2 Weeks */}
              {(() => {
                const focusSummary = getStudentTeacherFocusNote(student, safeReports);
                return (
                  <div
                    className={`rounded-xl p-3.5 border transition-all space-y-2 ${
                      focusSummary.hasLowScores
                        ? 'bg-amber-50/90 border-amber-300 text-amber-950 shadow-2xs'
                        : 'bg-slate-50/80 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold flex items-center gap-1.5">
                        <Target className={`w-3.5 h-3.5 ${focusSummary.hasLowScores ? 'text-amber-600' : 'text-slate-500'}`} />
                        <span>Teacher Focus Note</span>
                        <span className="text-[10px] font-medium text-slate-500 bg-white/90 px-1.5 py-0.5 rounded border border-slate-200/80">
                          Last 2 Weeks
                        </span>
                      </span>

                      {focusSummary.hasLowScores ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          <span>Improvement Needed</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          ✓ On Track
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium leading-relaxed">
                      {focusSummary.noteText}
                    </p>

                    {/* Specific topic badges with low score percentages */}
                    {focusSummary.lowTopics.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                          Focus Topics:
                        </span>
                        {focusSummary.lowTopics.map((t) => (
                          <span
                            key={t.topicName}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-amber-300 text-amber-950 shadow-2xs"
                            title={t.assessmentName ? `Latest Score: ${t.percentage}% from ${t.assessmentName}` : undefined}
                          >
                            <span>{t.topicName}</span>
                            <span className="font-mono text-rose-700 font-extrabold bg-rose-50 px-1 rounded border border-rose-200">
                              {t.percentage}%
                            </span>
                            {t.assessmentName && (
                              <span className="text-[10px] text-slate-500 font-medium">
                                ({t.assessmentName})
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Private Student Portal Box */}
              <div className="bg-indigo-50/60 rounded-xl p-3 border border-indigo-100 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-indigo-950 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Private Portal Link</span>
                  </span>
                  <button
                    onClick={() => onRegenerateToken(student.id)}
                    title="Regenerate & Revoke Old Link"
                    className="text-[11px] text-indigo-700 hover:text-indigo-900 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Regenerate</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/student/${student.portalToken || student.id}`}
                    className="bg-white text-[11px] text-slate-700 px-2.5 py-1.5 rounded-lg border border-indigo-200 flex-1 font-mono select-all"
                  />
                  <button
                    onClick={() => handleCopyLink(student.portalToken || student.id, student.id)}
                    className="bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-indigo-200 flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  >
                    {copiedTokenId === student.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTokenId === student.id ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <button
                    onClick={() => {
                      const portalUrl = `${window.location.origin}/student/${student.portalToken || student.id}`;
                      window.open(portalUrl, '_blank');
                    }}
                    title="Open Student Portal in new tab"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </button>
                  <button
                    onClick={() => onSelectStudentForPortal(student.id)}
                    title="Preview Portal inside App"
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  >
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              {/* Action Buttons Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOpenScheduleModal(student.id)}
                    className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <CalendarIcon className="w-3.5 h-3.5 text-indigo-400" />
                    <span>+ Schedule Lesson</span>
                  </button>
                  <button
                    onClick={() => onOpenPackageModal(student.id)}
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold px-3 py-1.5 rounded-lg border border-indigo-200 flex items-center gap-1 transition-colors"
                  >
                    <PackageIcon className="w-3.5 h-3.5" />
                    <span>+ Add Package</span>
                  </button>
                </div>

                <button
                  onClick={() => setDetailStudent(student)}
                  className="text-xs font-bold text-slate-600 hover:text-indigo-600 flex items-center gap-1 transition-colors"
                >
                  <span>Full History</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredStudents.length === 0 && (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 p-8 space-y-4 shadow-2xs">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto border border-indigo-100">
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-800">
              {students.length === 0 ? 'No students yet' : 'No students match your filter'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              {students.length === 0 
                ? 'Add your first student to get started. You can assign lesson packages, track remaining hours, and schedule lessons.'
                : 'Try adjusting your search query or status filter to see other students.'}
            </p>
          </div>
          <button
            id="btn-empty-add-student"
            onClick={onOpenAddStudentModal}
            className="inline-flex items-center gap-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 rounded-xl transition-all shadow-sm active:scale-98 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Add Your First Student</span>
          </button>
        </div>
      )}

      {/* Full Student Detail Drawer / Modal */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-white">{detailStudent.name}</h3>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                    {detailStudent.grade}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {detailStudent.subject} • Added {formatDateDisplay(detailStudent.createdAt.split('T')[0])}
                </p>
                <div className="flex items-center gap-2 mt-1.5 text-xs">
                  <span className="text-indigo-200 flex items-center gap-1 font-medium bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                    <MapPin className="w-3 h-3 text-indigo-400 shrink-0" />
                    <span>{formatStudentLocation(detailStudent.country, detailStudent.city)}</span>
                  </span>
                  <span className="text-slate-300 font-mono text-[10px] bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                    {detailStudent.timeZone || 'Asia/Manila'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setDetailStudent(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* Teacher Focus Note - Low Scores from Last 2 Weeks */}
              {(() => {
                const focusSummary = getStudentTeacherFocusNote(detailStudent, safeReports);
                return (
                  <div
                    className={`rounded-xl p-4 border transition-all space-y-2.5 ${
                      focusSummary.hasLowScores
                        ? 'bg-amber-50 border-amber-300 text-amber-950 shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold flex items-center gap-1.5 text-sm">
                        <Target className={`w-4 h-4 ${focusSummary.hasLowScores ? 'text-amber-600' : 'text-slate-500'}`} />
                        <span>Teacher Focus Note</span>
                        <span className="text-[11px] font-medium text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                          Last 2 Weeks Window
                        </span>
                      </span>

                      {focusSummary.hasLowScores ? (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Immediate Focus Needed</span>
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                          ✓ On Track
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium leading-relaxed">
                      {focusSummary.noteText}
                    </p>

                    {focusSummary.lowTopics.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-200/80">
                        <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                          Specific Weak Topics (&lt; 70%):
                        </span>
                        {focusSummary.lowTopics.map((t) => (
                          <span
                            key={t.topicName}
                            className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-950 shadow-2xs"
                          >
                            <span>{t.topicName}</span>
                            <span className="font-mono text-rose-700 font-extrabold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 text-[11px]">
                              {t.percentage}%
                            </span>
                            {t.assessmentName && (
                              <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                {t.assessmentName}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-500 font-normal">({t.subject})</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Private Notes */}
              {detailStudent.notes && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs">
                  <span className="font-bold text-amber-900 block mb-1">Private Tutor Notes:</span>
                  <p className="text-amber-800">{detailStudent.notes}</p>
                </div>
              )}

              {/* Academic Progress & Subject Performance Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    <span>Academic Progress & Exam Reports</span>
                  </h4>
                  <button
                    onClick={() => {
                      const st = detailStudent;
                      setDetailStudent(null);
                      setProgressStudent(st);
                    }}
                    className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Open Progress Workspace</span>
                  </button>
                </div>

                <div className="bg-emerald-50/40 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-950">
                      Enrolled Subjects:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(detailStudent.subjects && detailStudent.subjects.length > 0 ? detailStudent.subjects : [detailStudent.subject || 'Mathematics']).map((s) => (
                        <span key={s} className="bg-white border border-emerald-300 text-emerald-900 px-2 py-0.5 rounded-md font-bold text-[11px]">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Reports Count & Summary */}
                  {(() => {
                    const studentReports = safeReports.filter((r) => r && r.studentId === detailStudent.id);
                    if (studentReports.length === 0) {
                      return (
                        <p className="text-xs text-slate-500 italic">
                          No progress reports created yet. Click "Open Progress Workspace" to log exam scores and upcoming topics.
                        </p>
                      );
                    }

                    return (
                      <div className="space-y-2 pt-1 border-t border-emerald-100">
                        {studentReports.map((r) => (
                          <div key={r.id} className="bg-white border border-emerald-100 rounded-lg p-2.5 flex items-center justify-between text-xs">
                            <div>
                              <strong className="text-slate-900">{r.subject}</strong> — <span className="text-slate-600">{r.periodLabel}</span>
                              <span className="text-[10px] text-slate-400 block">{r.topics?.length || 0} topic(s) assessed</span>
                            </div>
                            {r.overallAverage !== undefined ? (
                              <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${getScoreRating(r.overallAverage).badgeClass}`}>
                                {r.overallAverage}% Avg
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[11px] italic">In progress</span>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Packages Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <PackageIcon className="w-4 h-4 text-indigo-600" />
                    <span>Package History & Balances</span>
                  </h4>
                  <button
                    onClick={() => {
                      setDetailStudent(null);
                      onOpenPackageModal(detailStudent.id);
                    }}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-bold"
                  >
                    + Add New Package
                  </button>
                </div>

                <div className="space-y-2">
                  {syncPackageBalances(
                    detailStudent.id,
                    safePackages.filter((p) => p && p.studentId === detailStudent.id),
                    safeLessons
                  ).map((pkg) => (
                    <div key={pkg.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-900">{pkg.packageName}</div>
                        <div className="text-slate-500 mt-0.5">
                          Purchased: {pkg.purchaseDate} • Price: {settings.currency}{pkg.price}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-indigo-700">
                          {pkg.remainingHours} / {pkg.totalHours} hrs left
                        </div>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          pkg.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {pkg.status} ({pkg.paymentStatus})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lessons Log Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <CalendarIcon className="w-4 h-4 text-indigo-600" />
                    <span>Lesson History ({safeLessons.filter((l) => l && l.studentId === detailStudent.id).length})</span>
                  </h4>
                  <button
                    onClick={() => {
                      setDetailStudent(null);
                      onOpenScheduleModal(detailStudent.id);
                    }}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-bold"
                  >
                    + Schedule Lesson
                  </button>
                </div>

                <div className="space-y-2">
                  {safeLessons.filter((l) => l && l.studentId === detailStudent.id).map((les) => (
                    <div key={les.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-900">{les.title}</div>
                        <div className="text-slate-500 mt-0.5">
                          {formatDateDisplay(les.date)} • {formatTime12h(les.startTime)} ({les.duration} hr)
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="font-bold text-slate-900">{settings.currency}{les.fee}</div>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            les.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                          }`}>
                            {les.status} • {les.paymentStatus}
                          </span>
                        </div>
                        {onToggleLessonCompletion && (
                          <button
                            onClick={() => onToggleLessonCompletion(les.id)}
                            title={les.status === 'Completed' ? 'Mark Scheduled (reopen)' : 'Mark as Completed'}
                            className={`px-2 py-1 rounded-lg border transition-all cursor-pointer flex items-center gap-1 text-[11px] font-bold ${
                              les.status === 'Completed'
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200'
                                : 'bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
                            }`}
                          >
                            <CheckCircle2 className={`w-3.5 h-3.5 ${les.status === 'Completed' ? 'text-emerald-600' : 'text-slate-400'}`} />
                            <span>{les.status === 'Completed' ? 'Completed ✓' : 'Mark Done'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setDetailStudent(null)}
                className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Progress Management Modal */}
      {progressStudent && (
        <StudentProgressManager
          student={progressStudent}
          allReports={safeReports}
          allStudents={safeStudents}
          existingReports={safeReports.filter((r) => r && r.studentId === progressStudent.id)}
          settings={settings}
          onClose={() => setProgressStudent(null)}
          onSelectStudent={(s) => setProgressStudent(s)}
          onSaveReport={(report) => {
            if (onSaveProgressReport) {
              onSaveProgressReport(report);
            }
          }}
          onDeleteReport={(reportId) => {
            if (onDeleteProgressReport) {
              onDeleteProgressReport(reportId);
            }
          }}
          onUpdateStudentSubjects={(subjects) => {
            if (onUpdateStudentSubjects) {
              onUpdateStudentSubjects(progressStudent.id, subjects);
            }
          }}
        />
      )}

      {/* Academy-Wide Topic Progress Score Explorer Modal */}
      <TopicScoreExplorerModal
        isOpen={isTopicExplorerOpen}
        onClose={() => setIsTopicExplorerOpen(false)}
        students={safeStudents}
        progressReports={safeReports}
        initialTopicQuery={topicExplorerInitialQuery}
        onSelectStudentForProgress={(s) => {
          setIsTopicExplorerOpen(false);
          setProgressStudent(s);
        }}
      />

    </div>
  );
};
