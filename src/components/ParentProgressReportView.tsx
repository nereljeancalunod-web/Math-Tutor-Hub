import React, { useRef, useState, useMemo } from 'react';
import { 
  TrendingUp, 
  FileSpreadsheet, 
  CheckCircle2, 
  MessageSquare, 
  ListOrdered, 
  HelpCircle, 
  Printer, 
  Download, 
  Check, 
  GraduationCap, 
  Loader2,
  Calendar,
  Layers,
  Sparkles,
  School,
  ArrowRight,
  ArrowDown,
  Search,
  X
} from 'lucide-react';
import { 
  StudentProgressReport, 
  AppSettings, 
  ReportPeriodType 
} from '../types';
import { 
  getScoreRating, 
  calculateTopicAverage, 
  calculateSubjectAverage, 
  calculateTopicProgressDiff, 
  calculateReportProgressSummary,
  calculateAssessmentColumnAverages,
  calculateStartingVsCurrentSummary,
  getStatusBadgeClass, 
  getEffectiveAssessmentColumns 
} from '../utils/progress';
import { exportReportToPdf } from '../utils/pdfExport';

export interface ParentProgressReportViewProps {
  student: {
    id?: string;
    name: string;
    grade?: string;
    subject?: string;
  };
  report: StudentProgressReport;
  allReports?: StudentProgressReport[];
  referencedWeeklyReports?: Array<{
    id: string;
    periodLabel: string;
    numberOfClasses?: number;
    shareToken?: string;
    isShared: boolean;
  }>;
  settings?: Partial<AppSettings>;
  tutorInfo?: {
    name?: string;
    businessName?: string;
    email?: string;
    timezone?: string;
    currency?: string;
  };
  isPublicView?: boolean;
  showActions?: boolean;
  onSelectWeeklyReport?: (weeklyReport: StudentProgressReport | { id: string; periodLabel: string; shareToken?: string }) => void;
  className?: string;
}

export const ParentProgressReportView: React.FC<ParentProgressReportViewProps> = ({
  student,
  report,
  allReports = [],
  referencedWeeklyReports: propReferencedReports,
  settings,
  tutorInfo,
  isPublicView = false,
  showActions = true,
  onSelectWeeklyReport,
  className = '',
}) => {
  const reportRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [topicSearch, setTopicSearch] = useState('');

  // Filtered topics based on search query
  const filteredTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return report?.topics || [];
    return (report?.topics || []).filter((t) => (t.topicName || '').toLowerCase().includes(q));
  }, [report?.topics, topicSearch]);

  // Overall average for report
  const reportOverallAverage = useMemo(() => {
    if (!report || !report.topics) return undefined;
    return report.overallAverage ?? calculateSubjectAverage(report.topics);
  }, [report]);

  // Assessment columns
  const effectiveColumns = useMemo(() => {
    return getEffectiveAssessmentColumns(report);
  }, [report]);

  // Learning progress summary across individual topics
  const progressSummary = useMemo(() => {
    return calculateReportProgressSummary(report?.topics);
  }, [report]);

  // Starting Average vs Current Average summary based strictly on recorded assessment periods
  const startingVsCurrent = useMemo(() => {
    return calculateStartingVsCurrentSummary(effectiveColumns, report?.topics || [], student.name);
  }, [effectiveColumns, report?.topics, student.name]);

  // Column averages for every assessment column
  const columnAverages = useMemo(() => {
    return startingVsCurrent.columnAverages;
  }, [startingVsCurrent]);

  // Referenced weekly reports (only show if shared or if tutor preview)
  const referencedWeeklyReports = useMemo(() => {
    if (propReferencedReports && propReferencedReports.length > 0) {
      return propReferencedReports;
    }
    if (!report || report.periodType !== 'monthly' || !report.selectedWeeklyReportIds || report.selectedWeeklyReportIds.length === 0) {
      return [];
    }
    return allReports.filter((r) => {
      if (!report.selectedWeeklyReportIds?.includes(r.id)) return false;
      // If public view, only expose if weekly report is also shared with parent
      if (isPublicView) {
        return r.sharedWithParent !== false;
      }
      return true;
    });
  }, [report, allReports, propReferencedReports, isPublicView]);

  // Tutor / Business Name
  const displayBusinessName = tutorInfo?.businessName || settings?.businessName || 'Tutoring Progress Report';
  const displayTutorName = tutorInfo?.name || settings?.tutorName || 'Tutor';

  // Handle Print
  const handlePrint = () => {
    window.print();
  };

  // Handle PDF Export
  const handleExportPdf = async () => {
    if (!reportRef.current || isExportingPdf) return;

    try {
      setIsExportingPdf(true);
      setExportSuccessMessage(null);

      const downloadedName = await exportReportToPdf(reportRef.current, {
        studentName: student.name,
        subject: report.subject,
        periodType: report.periodType,
        periodLabel: report.periodLabel,
      });

      setExportSuccessMessage(`Downloaded: ${downloadedName}`);
      setTimeout(() => setExportSuccessMessage(null), 4000);
    } catch (err: any) {
      console.error('Failed to export report to PDF:', err);
      alert('Failed to generate PDF. Please try printing to PDF as a fallback.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className={`space-y-6 ${className}`}>
      
      {/* Top Action Bar (Print & Export/Download) */}
      {showActions && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 p-3.5 rounded-2xl shadow-2xs print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <span>Official Student Progress Document</span>
            </span>
            {exportSuccessMessage && (
              <span className="text-xs text-emerald-600 font-semibold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 animate-fade-in">
                ✓ {exportSuccessMessage}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold px-3.5 py-2 rounded-xl shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all hover:border-slate-300"
              title="Open browser print dialog"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>Print</span>
            </button>

            {/* Export / Download PDF Button */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
              title="Download high-fidelity PDF copy matching this exact view"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-white" />
                  <span>Export / Download PDF</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Main Printable & Exportable Canvas Container */}
      <div 
        ref={reportRef} 
        id="parent-progress-report-view" 
        className="space-y-6 bg-white p-2 sm:p-4 rounded-3xl print:p-0 print:border-none print:shadow-none"
      >
        
        {/* Header Summary Banner */}
        <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden print:bg-slate-900 print:text-white print:rounded-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2.5">
              
              {/* Type Badge & Classes Count */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[11px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full border ${
                  report.periodType === 'weekly'
                    ? 'bg-teal-500/20 text-teal-300 border-teal-400/30'
                    : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30'
                }`}>
                  {report.periodType === 'weekly' ? 'Weekly Progress Report' : 'Monthly Progress Report'}
                </span>
                
                <span className="text-xs bg-white/10 px-2.5 py-0.5 rounded-full text-indigo-100 font-medium">
                  Classes: {report.numberOfClasses !== undefined ? report.numberOfClasses : (report.periodType === 'weekly' ? 2 : 7)}
                </span>

                {student.grade && (
                  <span className="text-xs bg-white/10 px-2.5 py-0.5 rounded-full text-indigo-200">
                    Grade {student.grade}
                  </span>
                )}
              </div>

              {/* Title & Subject */}
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {student.name}'s {report.periodType === 'monthly' ? 'Monthly' : 'Weekly'} Progress
              </h1>

              {/* Sub-meta */}
              <p className="text-xs sm:text-sm text-indigo-200">
                Subject: <strong className="text-white">{report.subject}</strong> • Reporting Period: <strong className="text-white">{report.periodLabel}</strong>
              </p>

              {/* Academy / Tutor Branding */}
              <div className="pt-1 text-[11px] text-indigo-300/90 flex items-center gap-2">
                <School className="w-3.5 h-3.5 text-indigo-400" />
                <span>{displayBusinessName} • Tutor: {displayTutorName}</span>
              </div>

              {/* Referenced Weekly Source Records */}
              {referencedWeeklyReports.length > 0 && (
                <div className="pt-2">
                  <span className="text-[11px] font-semibold text-indigo-300 block mb-1">
                    Synthesized from {referencedWeeklyReports.length} weekly records:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {referencedWeeklyReports.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          if (onSelectWeeklyReport) {
                            onSelectWeeklyReport(w);
                          } else if (isPublicView && (w as any).shareToken) {
                            window.location.href = `/progress/${(w as any).shareToken}`;
                          }
                        }}
                        className="text-[11px] bg-white/10 hover:bg-white/20 border border-white/20 px-2.5 py-0.5 rounded-lg text-white font-medium transition-colors cursor-pointer flex items-center gap-1 print:border-white/40"
                        title={onSelectWeeklyReport ? "Click to view this weekly report" : ((w as any).shareToken ? "Click to view this shared weekly report" : undefined)}
                      >
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>{w.periodLabel} ({w.numberOfClasses || 2} classes)</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Performance KPI Cards */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
              
              {/* Primary Metric: Starting vs Current Progress */}
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 text-center sm:text-left shrink-0 flex-1 sm:flex-initial min-w-[220px] print:bg-slate-800">
                <span className="text-[11px] uppercase tracking-wider font-bold text-indigo-200 block">
                  Learning Growth Trajectory
                </span>
                {startingVsCurrent.hasMultipleAssessments && startingVsCurrent.diffFormatted ? (
                  <div className="mt-1">
                    <div className="flex items-center justify-center sm:justify-start gap-2">
                      <span className="text-2xl sm:text-3xl font-extrabold text-white font-mono">
                        {startingVsCurrent.diffFormatted}
                      </span>
                      <span className="text-xl">{startingVsCurrent.trendEmoji}</span>
                    </div>
                    <p className="text-[11px] text-indigo-200 mt-0.5">
                      {startingVsCurrent.startingAverage}% → {startingVsCurrent.currentAverage}% ({startingVsCurrent.diffFullFormatted})
                    </p>
                  </div>
                ) : startingVsCurrent.hasData ? (
                  <div className="mt-2">
                    <span className="text-2xl font-extrabold text-white font-mono">
                      {startingVsCurrent.startingAverage}%
                    </span>
                    <p className="text-[10px] text-indigo-200 mt-0.5">
                      Initial assessment recorded ({startingVsCurrent.startingColumnName})
                    </p>
                  </div>
                ) : (
                  <div className="mt-2">
                    <span className="text-xs text-indigo-200 italic block">
                      Assessment tracking in progress
                    </span>
                    <p className="text-[10px] text-indigo-300 mt-0.5">
                      Tracks score gain across assessments
                    </p>
                  </div>
                )}
              </div>

              {/* Secondary Metric: Current / Latest Assessment Average */}
              {startingVsCurrent.currentAverage !== undefined && (
                <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-4 border border-white/10 text-center shrink-0 min-w-[130px] print:bg-slate-800">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-indigo-300 block">
                    Current Average
                  </span>
                  <span className="text-xl font-bold text-white font-mono block mt-1">
                    {startingVsCurrent.currentAverage}%
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block mt-1 ${getScoreRating(startingVsCurrent.currentAverage).badgeClass}`}>
                    {getScoreRating(startingVsCurrent.currentAverage).label}
                  </span>
                </div>
              )}

            </div>
          </div>
        </div>

        {/* Prominent Starting Average vs Current Average Summary Card */}
        {startingVsCurrent.hasData && (
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-indigo-900/50 print:bg-slate-900 print:text-white print:border-slate-700">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-indigo-800/60 pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                <h3 className="font-extrabold text-sm sm:text-base tracking-wider uppercase text-indigo-100">
                  {report.subject || 'Subject'} Progress
                </h3>
              </div>
              <span className="text-xs text-indigo-300 font-medium">
                First vs Latest Recorded Assessment Comparison
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-4 py-4 sm:py-5">
              
              {/* Starting Average Box */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-300 block">
                  Starting Average
                </span>
                {startingVsCurrent.startingColumnName && (
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    {startingVsCurrent.startingColumnName}
                  </span>
                )}
                <div className="text-3xl sm:text-4xl font-extrabold text-white font-mono mt-1">
                  {startingVsCurrent.startingAverage !== undefined ? `${startingVsCurrent.startingAverage}%` : '—'}
                </div>
              </div>

              {/* Transition Indicator / Progress Diff */}
              <div className="flex flex-col items-center justify-center text-center px-2">
                <div className="hidden md:flex items-center justify-center w-10 h-10 rounded-full bg-white/10 text-indigo-200 mb-2">
                  <ArrowRight className="w-5 h-5 text-indigo-300" />
                </div>
                <div className="flex md:hidden items-center justify-center w-8 h-8 rounded-full bg-white/10 text-indigo-200 my-1">
                  <ArrowDown className="w-4 h-4 text-indigo-300" />
                </div>

                {startingVsCurrent.hasMultipleAssessments && startingVsCurrent.diffFullFormatted ? (
                  <div className="space-y-1">
                    <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-bold shadow-xs border ${
                      startingVsCurrent.diff && startingVsCurrent.diff > 0
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : startingVsCurrent.diff && startingVsCurrent.diff < 0
                        ? 'bg-amber-500 text-white border-amber-400'
                        : 'bg-indigo-600 text-white border-indigo-400'
                    }`}>
                      <span>{startingVsCurrent.trendEmoji}</span>
                      <span>{startingVsCurrent.diffFullFormatted}</span>
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-indigo-300 italic bg-white/10 px-3 py-1 rounded-lg">
                    Initial Baseline Recorded
                  </span>
                )}
              </div>

              {/* Current Average Box */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-300 block">
                  Current Average
                </span>
                {startingVsCurrent.currentColumnName && (
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    {startingVsCurrent.currentColumnName}
                  </span>
                )}
                <div className="text-3xl sm:text-4xl font-extrabold text-white font-mono mt-1">
                  {startingVsCurrent.currentAverage !== undefined ? `${startingVsCurrent.currentAverage}%` : '—'}
                </div>
              </div>

            </div>

            {/* Plain English statement for parents */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 text-center sm:text-left">
              <p className="text-xs sm:text-sm text-indigo-100 font-medium leading-relaxed">
                💬 <strong className="text-white">{student.name}:</strong> {startingVsCurrent.statement}
              </p>
            </div>
          </div>
        )}

        {/* 2. Quick Note for Parents */}
        {report.quickParentNote && (
          <div className="bg-gradient-to-r from-indigo-50 via-white to-blue-50/70 border-2 border-indigo-200/90 rounded-2xl p-5 sm:p-6 shadow-xs space-y-2.5 print:border-indigo-300 print:bg-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-xs sm:text-sm tracking-wide uppercase">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Quick Note for Parents</span>
              </div>
              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/80 px-2.5 py-0.5 rounded-full border border-indigo-200">
                10-Sec Summary
              </span>
            </div>
            <p className="text-sm sm:text-base text-slate-900 font-medium leading-relaxed">
              "{report.quickParentNote}"
            </p>
          </div>
        )}

        {/* 3. Main Topic Performance Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden space-y-3 p-5 print:border-slate-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                <span>Topic Progress & Assessment Scores</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Individual assessment scores alongside the overall column averages and first-to-latest progress.
              </p>
            </div>
            <span className="text-xs text-slate-600 bg-slate-100 font-semibold px-2.5 py-1 rounded-lg self-start sm:self-auto print:border">
              {report.topics?.length || 0} Topics Tracked
            </span>
          </div>

          {(!report.topics || report.topics.length === 0) ? (
            <div className="text-center py-8 text-slate-400 text-xs">
              No specific topic records published for this period.
            </div>
          ) : (
            <>
              {/* Topic search bar */}
              {report.topics.length > 2 && (
                <div className="relative print:hidden">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={topicSearch}
                    onChange={(e) => setTopicSearch(e.target.value)}
                    placeholder="Search a topic to view its exam scores..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                  {topicSearch && (
                    <button
                      type="button"
                      onClick={() => setTopicSearch('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              {filteredTopics.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No topics matching "{topicSearch}".
                  <button
                    type="button"
                    onClick={() => setTopicSearch('')}
                    className="ml-2 font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px] print:bg-slate-100">
                        <th className="py-3 px-4 rounded-l-xl min-w-[160px]">Topic</th>
                        {effectiveColumns.map((col, colIdx) => (
                          <th key={col.id || colIdx} className="py-3 px-3 min-w-[110px]">
                            {col.name || `Exam ${colIdx + 1}`}
                          </th>
                        ))}
                        <th className="py-3 px-4 min-w-[180px]">
                          <div className="flex items-center gap-1">
                            <span>Progress</span>
                            <span className="text-[10px] text-slate-400 font-normal normal-case">Latest − First</span>
                          </div>
                        </th>
                        <th className="py-3 px-4 text-right rounded-r-xl min-w-[110px]">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                      {filteredTopics.map((topic) => {
                        const analysis = calculateTopicProgressDiff(topic);

                    return (
                      <tr key={topic.id} className="hover:bg-slate-50/80 transition-colors">
                        
                        {/* Topic Name */}
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {topic.topicName || 'General Topic'}
                        </td>

                        {/* Assessment Score Columns */}
                        {effectiveColumns.map((col, colIdx) => {
                          const asm = topic.assessments[colIdx];
                          return (
                            <td key={col.id || colIdx} className="py-3.5 px-3">
                              {asm && (asm.score !== undefined || asm.percentage > 0) ? (
                                <span className={`inline-flex items-center gap-1 font-mono px-2 py-1 rounded-lg text-xs border ${getScoreRating(asm.percentage).badgeClass}`}>
                                  {asm.score !== undefined && asm.totalScore !== undefined
                                    ? `${asm.score}/${asm.totalScore} (${asm.percentage}%)`
                                    : `${asm.percentage}%`}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-mono">—</span>
                              )}
                            </td>
                          );
                        })}

                        {/* First-to-Latest Progress Growth Column */}
                        <td className="py-3.5 px-4">
                          {analysis.hasEnoughData && analysis.diffFormatted ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${analysis.badgeClass}`}>
                                  <span>{analysis.diffFormatted}</span>
                                  <span>{analysis.trendEmoji}</span>
                                </span>
                                <span className="text-[11px] text-slate-600 font-medium hidden sm:inline">
                                  {analysis.interpretation}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
                                <span>{analysis.scoreSequenceText}</span>
                              </div>
                            </div>
                          ) : analysis.validScores.length === 1 ? (
                            <div className="space-y-0.5">
                              <span className="text-slate-400 font-mono font-bold">—</span>
                              <span className="text-[10px] text-slate-500 block italic">
                                Single assessment recorded
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-mono">—</span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 text-right">
                          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${getStatusBadgeClass(topic.status)}`}>
                            {topic.status || 'In Progress'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Calculated Overall AVERAGE Row */}
                  <tr className="bg-slate-100/95 font-extrabold border-t-2 border-slate-300 text-slate-900 print:bg-slate-200">
                    <td className="py-3.5 px-4 font-black tracking-wider text-xs text-slate-900">
                      <span className="bg-slate-900 text-white px-2 py-0.5 rounded text-[11px] font-black mr-1.5">
                        AVERAGE
                      </span>
                    </td>

                    {/* Column Averages */}
                    {effectiveColumns.map((col, colIdx) => {
                      const colAvg = columnAverages[colIdx]?.average;
                      return (
                        <td key={col.id || colIdx} className="py-3.5 px-3">
                          {colAvg !== undefined ? (
                            <span className={`inline-flex items-center gap-1 font-mono px-2.5 py-1 rounded-lg text-xs font-black border ${getScoreRating(colAvg).badgeClass}`}>
                              {colAvg}%
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono font-bold">—</span>
                          )}
                        </td>
                      );
                    })}

                    {/* Overall Progress from Starting Average to Current Average */}
                    <td className="py-3.5 px-4">
                      {startingVsCurrent.hasMultipleAssessments && startingVsCurrent.diffFormatted ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-black border ${startingVsCurrent.badgeClass}`}>
                              <span>{startingVsCurrent.diffFormatted}</span>
                              <span>{startingVsCurrent.trendEmoji}</span>
                            </span>
                            <span className="text-[11px] text-slate-700 font-bold hidden sm:inline">
                              {startingVsCurrent.diff && startingVsCurrent.diff > 0 ? 'Overall Improvement' : startingVsCurrent.diff && startingVsCurrent.diff < 0 ? 'Review Needed' : 'Stable'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {startingVsCurrent.startingAverage}% → {startingVsCurrent.currentAverage}%
                          </div>
                        </div>
                      ) : startingVsCurrent.hasData ? (
                        <span className="text-[11px] text-slate-500 italic">Initial baseline</span>
                      ) : (
                        <span className="text-slate-400 font-mono font-bold">—</span>
                      )}
                    </td>

                    {/* Status Column for Average Row */}
                    <td className="py-3.5 px-4 text-right text-slate-400 font-mono text-xs">
                      —
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>

        {/* Topics Covered Summary Card */}
        {report.topics && report.topics.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3 print:border-slate-300">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Topics Covered</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {report.topics.filter((t) => t.topicName).map((t) => (
                <span key={t.id} className="bg-white border border-slate-200 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-xl shadow-2xs flex items-center gap-1.5 print:border-slate-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t.topicName}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Progress Calculation Guide Card */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 space-y-3 print:border-slate-300">
          <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
            <HelpCircle className="w-4 h-4 text-indigo-600" />
            <span>How Progress Is Calculated</span>
          </div>
          
          <p className="text-xs text-slate-600 leading-relaxed">
            Progress represents the actual change in percentage points (<strong>pp</strong>) between the student’s <strong>first recorded assessment score</strong> and their <strong>most recent assessment score</strong> on that topic (e.g., 65% → 74% → 82% = <strong>+17 percentage points 📈</strong>).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-emerald-900">
              <span className="text-base">📈</span>
              <div>
                <strong className="block">+15 pp or higher</strong>
                <span className="text-[11px] text-emerald-700">Strong improvement</span>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 p-2.5 rounded-xl text-teal-900">
              <span className="text-base">📈</span>
              <div>
                <strong className="block">+5 to +14 pp</strong>
                <span className="text-[11px] text-teal-700">Good progress</span>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 p-2.5 rounded-xl text-blue-900">
              <span className="text-base">→</span>
              <div>
                <strong className="block">-4 to +4 pp</strong>
                <span className="text-[11px] text-blue-700">Relatively stable</span>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 p-2.5 rounded-xl text-amber-900">
              <span className="text-base">📉</span>
              <div>
                <strong className="block">-5 pp or lower</strong>
                <span className="text-[11px] text-amber-700">May need review</span>
              </div>
            </div>
          </div>
        </div>

        {/* Future Topics / Upcoming Learning Plan */}
        {report.futureTopics && report.futureTopics.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3 print:border-slate-300">
            <h3 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <ListOrdered className="w-4 h-4 text-indigo-600" />
              <span>Coming Up</span>
            </h3>
            <p className="text-xs text-slate-500">
              Topics scheduled next for {student.name}:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {report.futureTopics.map((fut, idx) => (
                <div key={fut.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-start gap-3 print:border-slate-300">
                  <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {fut.topicName}
                      </h4>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getStatusBadgeClass(fut.status)}`}>
                        {fut.status || 'Planned'}
                      </span>
                    </div>
                    {fut.description && (
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        {fut.description}
                      </p>
                    )}
                    {fut.targetDate && (
                      <span className="text-[10px] text-slate-400 block mt-1 font-mono">
                        Target: {fut.targetDate}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. Tutor's Additional Comments (if provided) */}
        {report.parentComment && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-2.5 print:border-slate-300">
            <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-xs sm:text-sm tracking-wide uppercase">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              <span>Tutor's Additional Comments</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed italic bg-slate-50 border border-slate-100 rounded-xl p-4">
              "{report.parentComment}"
            </p>
          </div>
        )}

      </div>
    </div>
  );
};
