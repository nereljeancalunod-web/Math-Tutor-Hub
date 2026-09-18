import React, { useState, useMemo } from 'react';
import {
  Search,
  X,
  FileSpreadsheet,
  TrendingUp,
  ArrowRight,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  BookOpen
} from 'lucide-react';
import { Student, StudentProgressReport } from '../types';
import {
  searchStudentsTopicExamScores,
  getScoreRating,
  getStatusBadgeClass,
  getAllKnownTopics
} from '../utils/progress';

interface TopicScoreExplorerModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  progressReports: StudentProgressReport[];
  initialTopicQuery?: string;
  onSelectStudentForProgress?: (student: Student) => void;
}

export const TopicScoreExplorerModal: React.FC<TopicScoreExplorerModalProps> = ({
  isOpen,
  onClose,
  students = [],
  progressReports = [],
  initialTopicQuery = '',
  onSelectStudentForProgress,
}) => {
  const [searchQuery, setSearchQuery] = useState(initialTopicQuery);

  // Update searchQuery if initialTopicQuery changes when opening
  React.useEffect(() => {
    if (initialTopicQuery) {
      setSearchQuery(initialTopicQuery);
    }
  }, [initialTopicQuery, isOpen]);

  const searchResults = useMemo(() => {
    return searchStudentsTopicExamScores(searchQuery, students, progressReports);
  }, [searchQuery, students, progressReports]);

  const allTopics = useMemo(() => {
    return getAllKnownTopics(progressReports);
  }, [progressReports]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 print:hidden">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <span>Topic Progress Tracker</span>
                <span className="text-[11px] font-semibold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                  All Exams Matrix
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Search any curriculum topic to reveal student scores across Exam 1, Exam 2, Exam 3, and all recorded tests.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar & Quick Topic Pills */}
        <div className="p-6 bg-slate-50 border-b border-slate-200 shrink-0 space-y-3">
          <div className="relative">
            <Search className="w-5 h-5 text-indigo-600 absolute left-3.5 top-3" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topic (e.g. Calculating With Powers, Linear Equations, Polynomial Factoring)..."
              className="w-full pl-11 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Known Topics Pills */}
          {allTopics.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1 mr-1">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Quick Topics:</span>
              </span>
              {allTopics.slice(0, 8).map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setSearchQuery(topic)}
                  className={`text-xs px-2.5 py-1 rounded-lg border font-medium transition-all cursor-pointer ${
                    searchQuery.toLowerCase() === topic.toLowerCase()
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700'
                  }`}
                >
                  {topic}
                </button>
              ))}
              {allTopics.length > 8 && (
                <span className="text-[11px] text-slate-400 font-medium">
                  +{allTopics.length - 8} more in database
                </span>
              )}
            </div>
          )}
        </div>

        {/* Modal Body / Results */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!searchQuery.trim() ? (
            /* Empty Search State: Topic Directory */
            <div className="text-center py-12 space-y-4 max-w-md mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-base text-slate-900">Type a topic name above</h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Search across all progress reports to immediately reveal how each student performed on Exam 1, Exam 2, Exam 3, and beyond.
                </p>
              </div>

              {allTopics.length > 0 && (
                <div className="pt-2 text-left bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-xs font-bold text-slate-700 mb-2.5 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Curriculum Topics Logged in Reports ({allTopics.length}):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                    {allTopics.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSearchQuery(t)}
                        className="text-xs bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : searchResults.studentRecords.length === 0 ? (
            /* No Results Found */
            <div className="text-center py-12 space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200 max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-sm text-slate-900">
                No exam scores found matching "{searchQuery}"
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                No students currently have progress reports or test scores recorded under this topic name. Try checking spelling or picking from the quick topics above.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer pt-1"
              >
                Clear search query
              </button>
            </div>
          ) : (
            /* Results Found: Metrics & All Exams Table */
            <div className="space-y-5">
              {/* Summary Metrics Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Students Tested
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-slate-900">
                      {searchResults.metrics.totalStudents}
                    </span>
                    <span className="text-xs text-slate-500">enrolled</span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Overall Average
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-indigo-600">
                      {searchResults.metrics.averageScore}%
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${getScoreRating(searchResults.metrics.averageScore).badgeClass}`}>
                      {getScoreRating(searchResults.metrics.averageScore).label}
                    </span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Needs Review
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className={`text-2xl font-black ${searchResults.metrics.needsReviewCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
                      {searchResults.metrics.needsReviewCount}
                    </span>
                    <span className="text-xs text-slate-500">students (&lt;70%)</span>
                  </div>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Mastered (85%+)
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-emerald-600">
                      {searchResults.metrics.masteredCount}
                    </span>
                    <span className="text-xs text-slate-500">students</span>
                  </div>
                </div>
              </div>

              {/* Exam Averages Bar */}
              {searchResults.metrics.examAverages.length > 0 && (
                <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Class Progression By Exam:</span>
                  </span>
                  <div className="flex items-center gap-4 flex-wrap">
                    {searchResults.metrics.examAverages.map((ea) => (
                      <div key={ea.columnName} className="flex items-center gap-1.5">
                        <span className="text-slate-600 font-medium">{ea.columnName}:</span>
                        <span className="font-mono font-bold text-indigo-900 bg-white px-2 py-0.5 rounded border border-indigo-200 shadow-2xs">
                          {ea.average > 0 ? `${ea.average}%` : 'No scores'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* All Exams Matrix Table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                    <span>Student Scores for All Exams — "{searchQuery}"</span>
                  </h4>
                  <span className="text-xs text-slate-500 font-medium">
                    {searchResults.studentRecords.length} student record{searchResults.studentRecords.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4 min-w-[200px]">Student</th>
                        <th className="py-3 px-3 min-w-[150px]">Matching Topic</th>
                        {searchResults.distinctExamColumns.map((colName) => (
                          <th key={colName} className="py-3 px-3 min-w-[120px] text-center">
                            {colName}
                          </th>
                        ))}
                        <th className="py-3 px-3 min-w-[110px] text-center">Trajectory</th>
                        <th className="py-3 px-3 min-w-[90px] text-center">Latest %</th>
                        <th className="py-3 px-3 min-w-[110px]">Status</th>
                        <th className="py-3 px-4 text-right min-w-[120px]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {searchResults.studentRecords.map((rec) => {
                        const studentObj = students.find((s) => s.id === rec.studentId);
                        const rating = getScoreRating(rec.latestScore);

                        return (
                          <tr key={`${rec.studentId}_${rec.topicName}`} className="hover:bg-slate-50/80 transition-colors">
                            {/* Student Name & Info */}
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{rec.studentName}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                <span>{rec.studentGrade}</span>
                                <span>•</span>
                                <span>{rec.studentSubject}</span>
                              </div>
                            </td>

                            {/* Matching Topic Name & Report */}
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-800">
                                {rec.topicName}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {rec.reportPeriodLabel}
                              </div>
                            </td>

                            {/* Dynamic Exam Columns */}
                            {searchResults.distinctExamColumns.map((colName) => {
                              const exam = rec.exams.find((e) => e.columnName === colName);
                              if (!exam || !exam.isRecorded) {
                                return (
                                  <td key={colName} className="py-3 px-3 text-center">
                                    <span className="text-slate-300 font-mono">—</span>
                                  </td>
                                );
                              }

                              const examRating = getScoreRating(exam.percentage);
                              return (
                                <td key={colName} className="py-3 px-3 text-center">
                                  <div className="inline-flex flex-col items-center">
                                    <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded border shadow-2xs ${examRating.badgeClass}`}>
                                      {exam.percentage}%
                                    </span>
                                    {typeof exam.score === 'number' && typeof exam.totalScore === 'number' && (
                                      <span className="text-[10px] text-slate-500 font-mono mt-0.5">
                                        {exam.score}/{exam.totalScore}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              );
                            })}

                            {/* Trajectory */}
                            <td className="py-3 px-3 text-center">
                              {rec.progressDiff !== undefined && rec.exams.filter((e) => e.isRecorded).length >= 2 ? (
                                <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono px-2 py-0.5 rounded-full ${
                                  rec.progressDiff > 0
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : rec.progressDiff < 0
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-slate-50 text-slate-600 border border-slate-200'
                                }`}>
                                  {rec.progressDiff > 0 ? `+${rec.progressDiff}%` : `${rec.progressDiff}%`}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">Initial</span>
                              )}
                            </td>

                            {/* Latest % */}
                            <td className="py-3 px-3 text-center">
                              <span className={`font-mono font-black text-sm ${
                                rec.latestScore !== undefined && rec.latestScore >= 70
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}>
                                {rec.latestScore !== undefined ? `${rec.latestScore}%` : '—'}
                              </span>
                            </td>

                            {/* Status */}
                            <td className="py-3 px-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusBadgeClass(rec.status)}`}>
                                {rec.status || 'In Progress'}
                              </span>
                            </td>

                            {/* Action to open workspace */}
                            <td className="py-3 px-4 text-right">
                              {studentObj && onSelectStudentForProgress ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onSelectStudentForProgress(studentObj);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                                  title={`Open progress tracker for ${rec.studentName}`}
                                >
                                  <span>Manage</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-100 border-t border-slate-200 px-6 py-3 flex items-center justify-between shrink-0 text-xs text-slate-500">
          <span>
            Showing real-time assessment data from all weekly and monthly progress reports.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-white hover:bg-slate-200 border border-slate-300 rounded-xl font-bold text-slate-700 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
