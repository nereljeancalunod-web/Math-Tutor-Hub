import React, { useState, useMemo } from 'react';
import { 
  BookOpen, 
  Calendar as CalendarIcon, 
  ChevronDown,
  Layers,
  CalendarDays,
  FileSpreadsheet
} from 'lucide-react';
import { 
  Student, 
  StudentProgressReport, 
  AppSettings 
} from '../types';
import { ParentProgressReportView } from './ParentProgressReportView';

interface StudentProgressPortalSectionProps {
  student: Student;
  reports?: StudentProgressReport[];
  settings: AppSettings;
}

export const StudentProgressPortalSection: React.FC<StudentProgressPortalSectionProps> = ({
  student,
  reports = [],
  settings,
}) => {
  const safeReports = reports || [];

  // Available subjects for this student (from student.subjects, student.subject, or reports)
  const availableSubjects = useMemo(() => {
    const subs = new Set<string>();
    if (student?.subjects && student.subjects.length > 0) {
      student.subjects.forEach((s) => subs.add(s));
    }
    if (student?.subject) subs.add(student.subject);
    safeReports.forEach((r) => {
      if (r && r.subject) subs.add(r.subject);
    });
    if (subs.size === 0) subs.add('Mathematics');
    return Array.from(subs);
  }, [student, safeReports]);

  const [activeSubject, setActiveSubject] = useState<string>(() => availableSubjects[0] || 'Mathematics');
  const [periodFilter, setPeriodFilter] = useState<'monthly' | 'weekly'>('monthly');

  // Filter reports for current subject (and ensure sharedWithParent is true)
  const subjectReports = useMemo(() => {
    return safeReports
      .filter((r) => r && r.studentId === student?.id && (r.subject || '').toLowerCase() === activeSubject.toLowerCase() && r.sharedWithParent !== false)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [safeReports, student?.id, activeSubject]);

  // Split into monthly vs weekly for clean navigation
  const monthlyReports = useMemo(() => {
    return subjectReports.filter((r) => r.periodType === 'monthly');
  }, [subjectReports]);

  const weeklyReports = useMemo(() => {
    return subjectReports.filter((r) => r.periodType === 'weekly');
  }, [subjectReports]);

  const displayedReports = useMemo(() => {
    if (periodFilter === 'monthly') {
      return monthlyReports.length > 0 ? monthlyReports : subjectReports;
    }
    return weeklyReports.length > 0 ? weeklyReports : subjectReports;
  }, [periodFilter, monthlyReports, weeklyReports, subjectReports]);

  const [selectedReportId, setSelectedReportId] = useState<string>('');

  // Keep selected report synchronized
  const activeReport = useMemo(() => {
    if (subjectReports.length === 0) return null;
    if (selectedReportId) {
      const found = subjectReports.find((r) => r.id === selectedReportId);
      if (found) return found;
    }
    // Default to first report of current filter
    if (periodFilter === 'monthly' && monthlyReports.length > 0) return monthlyReports[0];
    if (periodFilter === 'weekly' && weeklyReports.length > 0) return weeklyReports[0];
    return subjectReports[0];
  }, [subjectReports, selectedReportId, periodFilter, monthlyReports, weeklyReports]);

  const handleSelectWeeklyReport = (weeklyReport: StudentProgressReport) => {
    setPeriodFilter('weekly');
    setSelectedReportId(weeklyReport.id);
  };

  return (
    <div className="space-y-6">
      
      {/* Subject & Frequency Selector Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs space-y-3 print:hidden">
        
        {/* Subject Pills */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-slate-700">Subject:</span>
            <div className="flex flex-wrap gap-1.5">
              {availableSubjects.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    setActiveSubject(sub);
                    setSelectedReportId('');
                  }}
                  className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                    activeSubject.toLowerCase() === sub.toLowerCase()
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          {/* Monthly vs Weekly Frequency Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setPeriodFilter('monthly');
                setSelectedReportId('');
              }}
              className={`flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                periodFilter === 'monthly'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Monthly ({monthlyReports.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPeriodFilter('weekly');
                setSelectedReportId('');
              }}
              className={`flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                periodFilter === 'weekly'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Weekly ({weeklyReports.length})</span>
            </button>
          </div>
        </div>

        {/* Report Period Selector dropdown if multiple reports */}
        {displayedReports.length > 1 && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <CalendarIcon className="w-4 h-4 text-slate-400" />
            <span className="text-xs text-slate-500 font-medium">Select Period:</span>
            <div className="relative inline-block">
              <select
                value={activeReport?.id || ''}
                onChange={(e) => setSelectedReportId(e.target.value)}
                className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 pr-8 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {displayedReports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.periodLabel} ({r.periodType === 'weekly' ? 'Weekly' : 'Monthly'} • {r.numberOfClasses || (r.periodType === 'weekly' ? 2 : 7)} classes)
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        )}
      </div>

      {/* When no report found */}
      {!activeReport ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <FileSpreadsheet className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-lg font-bold text-slate-900">
              No {periodFilter} progress reports published yet
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Your tutor will publish detailed progress reports for {activeSubject} here soon. You will be able to review weekly milestones and monthly mastery gains.
            </p>
          </div>
        </div>
      ) : (
        /* Render Canonical ParentProgressReportView */
        <ParentProgressReportView
          student={student}
          report={activeReport}
          allReports={safeReports}
          settings={settings}
          tutorInfo={{
            name: settings.tutorName,
            businessName: settings.businessName,
            email: settings.tutorEmail,
            timezone: settings.timezone,
            currency: settings.currency,
          }}
          isPublicView={false}
          showActions={true}
          onSelectWeeklyReport={handleSelectWeeklyReport}
        />
      )}
    </div>
  );
};
