import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, 
  BookOpen, 
  Calendar as CalendarIcon, 
  PlusCircle, 
  Trash2, 
  Save, 
  Eye, 
  Printer, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  HelpCircle, 
  ChevronDown, 
  Sparkles, 
  Lock, 
  MessageSquare, 
  ListOrdered, 
  Edit2, 
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
  RefreshCw,
  Layers,
  CheckSquare,
  Square,
  Share2,
  CalendarDays,
  FileText,
  Copy,
  Check,
  Download,
  Link,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Search
} from 'lucide-react';
import { 
  Student, 
  StudentProgressReport, 
  TopicProgressItem, 
  AssessmentItem, 
  AssessmentColumnDef,
  FutureTopicItem, 
  TopicStatus, 
  FutureTopicStatus, 
  TopicPriority, 
  ReportPeriodType,
  AppSettings 
} from '../types';
import { 
  COMMON_SUBJECTS, 
  DEFAULT_ASSESSMENT_COLUMNS,
  getEffectiveAssessmentColumns,
  calculatePercentage, 
  getScoreRating, 
  calculateTopicAverage, 
  calculateSubjectAverage, 
  calculateTopicProgressDiff,
  calculateReportProgressSummary,
  calculateAssessmentColumnAverages,
  calculateStartingVsCurrentSummary,
  generateSuggestedParentNote,
  generateReportPeriodLabel, 
  generateId, 
  generateSecureShareToken,
  getStatusBadgeClass, 
  getPriorityBadgeClass,
  aggregateWeeklyReportsForMonthlyReport,
  getStudentTeacherFocusNote,
  searchStudentsTopicExamScores,
  getAllKnownTopics
} from '../utils/progress';
import { ParentProgressReportView } from './ParentProgressReportView';
import { exportReportToPdf } from '../utils/pdfExport';

interface StudentProgressManagerProps {
  isOpen?: boolean;
  onClose: () => void;
  student: Student;
  allReports?: StudentProgressReport[];
  existingReports?: StudentProgressReport[];
  settings: AppSettings;
  onSaveReport: (report: StudentProgressReport) => void;
  onDeleteReport?: (reportId: string) => void;
  onUpdateStudentSubjects?: (studentId: string, subjects: string[]) => void;
  allStudents?: Student[];
  onSelectStudent?: (student: Student) => void;
}

export const StudentProgressManager: React.FC<StudentProgressManagerProps> = ({
  isOpen = true,
  onClose,
  student,
  allReports = [],
  existingReports = [],
  settings,
  onSaveReport,
  onDeleteReport,
  onUpdateStudentSubjects,
  allStudents = [],
  onSelectStudent,
}) => {
  const reportsList = (allReports && allReports.length > 0) ? allReports : (existingReports || []);

  // Topic search state to reveal scores across all exams
  const [topicSearchQuery, setTopicSearchQuery] = useState('');
  const [showAllStudentsComparison, setShowAllStudentsComparison] = useState(false);

  // Student subjects management
  const [subjects, setSubjects] = useState<string[]>(() => {
    const list = student.subjects && student.subjects.length > 0 
      ? student.subjects 
      : [student.subject || 'Mathematics'];
    return Array.from(new Set(list));
  });

  const [activeSubject, setActiveSubject] = useState<string>(() => {
    return subjects[0] || student.subject || 'Mathematics';
  });

  // Adding custom subject inline
  const [isAddingCustomSubject, setIsAddingCustomSubject] = useState(false);
  const [customSubjectInput, setCustomSubjectInput] = useState('');

  // Selected report ID (or 'new')
  const studentReportsForSubject = useMemo(() => {
    return reportsList
      .filter((r) => r && r.studentId === student.id && (r.subject || '').toLowerCase() === activeSubject.toLowerCase())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [reportsList, student.id, activeSubject]);

  // Available weekly reports for this student and active subject
  const savedWeeklyReportsForSubject = useMemo(() => {
    return studentReportsForSubject
      .filter((r) => r.periodType === 'weekly')
      .sort((a, b) => {
        const dateA = a.startDate || a.createdAt;
        const dateB = b.startDate || b.createdAt;
        return dateB.localeCompare(dateA);
      });
  }, [studentReportsForSubject]);

  const [reportFilter, setReportFilter] = useState<'all' | 'weekly' | 'monthly'>('all');
  const [selectedReportId, setSelectedReportId] = useState<string>('new');
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [refreshNotification, setRefreshNotification] = useState<string | null>(null);

  // Active form state
  const [periodType, setPeriodType] = useState<ReportPeriodType>('monthly');
  const [monthYear, setMonthYear] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  });
  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    const first = now.getDate() - now.getDay() + 1; // Monday
    const d = new Date(now.setDate(first));
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const now = new Date();
    const first = now.getDate() - now.getDay() + 1;
    const last = first + 6; // Sunday
    const d = new Date(now.setDate(last));
    return d.toISOString().split('T')[0];
  });

  const [periodLabel, setPeriodLabel] = useState<string>('');
  const [numberOfClasses, setNumberOfClasses] = useState<number | ''>(2);

  // Selected weekly reports that feed into this monthly report
  const [selectedWeeklyReportIds, setSelectedWeeklyReportIds] = useState<string[]>([]);

  // Topics and Assessments
  const [topics, setTopics] = useState<TopicProgressItem[]>([]);
  const [futureTopics, setFutureTopics] = useState<FutureTopicItem[]>([]);
  const [assessmentColumns, setAssessmentColumns] = useState<AssessmentColumnDef[]>(DEFAULT_ASSESSMENT_COLUMNS);
  const [quickParentNote, setQuickParentNote] = useState<string>('');
  const [parentComment, setParentComment] = useState<string>('');
  const [privateTeacherNotes, setPrivateTeacherNotes] = useState<string>('');
  const [sharedWithParent, setSharedWithParent] = useState<boolean>(true);
  const [shareToken, setShareToken] = useState<string>('');

  // Parent View Share Modal state
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareModalTargetReport, setShareModalTargetReport] = useState<StudentProgressReport | null>(null);
  const [copiedLinkToast, setCopiedLinkToast] = useState(false);

  // PDF Export loading state in modal
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Initialize/load form data when selectedReportId changes
  useEffect(() => {
    if (selectedReportId === 'new') {
      // Default new monthly report
      setPeriodType('monthly');
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const currentMonthKey = `${y}-${m}`;
      setMonthYear(currentMonthKey);
      
      // Look for any weekly reports in this month
      const matchingWeeks = savedWeeklyReportsForSubject.filter((w) => {
        if (w.startDate) return w.startDate.startsWith(currentMonthKey);
        if (w.monthYear) return w.monthYear === currentMonthKey;
        return true;
      });

      const matchedWeekIds = matchingWeeks.map((w) => w.id);
      setSelectedWeeklyReportIds(matchedWeekIds);

      if (matchedWeekIds.length > 0) {
        const aggregated = aggregateWeeklyReportsForMonthlyReport(matchingWeeks);
        setTopics(aggregated.topics);
        setFutureTopics(aggregated.futureTopics);
        setAssessmentColumns(aggregated.assessmentColumns);
        setNumberOfClasses(aggregated.suggestedNumberOfClasses || 7);
      } else {
        setTopics([]);
        setFutureTopics([]);
        setAssessmentColumns(DEFAULT_ASSESSMENT_COLUMNS);
        setNumberOfClasses(7);
      }

      setQuickParentNote('');
      setParentComment('');
      setPrivateTeacherNotes('');
      setSharedWithParent(true);
      setShareToken(generateSecureShareToken());
      setPeriodLabel(generateReportPeriodLabel('monthly', undefined, undefined, currentMonthKey));
    } else {
      const report = studentReportsForSubject.find((r) => r.id === selectedReportId);
      if (report) {
        setPeriodType(report.periodType || 'monthly');
        setMonthYear(report.monthYear || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
        setStartDate(report.startDate || '');
        setEndDate(report.endDate || '');
        setPeriodLabel(report.periodLabel);
        setNumberOfClasses(report.numberOfClasses !== undefined ? report.numberOfClasses : (report.periodType === 'weekly' ? 2 : 7));
        setSelectedWeeklyReportIds(report.selectedWeeklyReportIds || []);
        setTopics(report.topics || []);
        setFutureTopics(report.futureTopics || []);
        setAssessmentColumns(getEffectiveAssessmentColumns(report, report.topics));
        setQuickParentNote(report.quickParentNote || '');
        setParentComment(report.parentComment || '');
        setPrivateTeacherNotes(report.privateTeacherNotes || '');
        setSharedWithParent(report.sharedWithParent !== false);
        setShareToken(report.shareToken || generateSecureShareToken());
      }
    }
    setRefreshNotification(null);
  }, [selectedReportId, activeSubject, studentReportsForSubject]);

  // Auto-generate period label when inputs change on new reports
  useEffect(() => {
    if (selectedReportId === 'new') {
      const label = generateReportPeriodLabel(periodType, startDate, endDate, monthYear);
      setPeriodLabel(label);
    }
  }, [periodType, startDate, endDate, monthYear, selectedReportId]);

  // Live Starting vs Current calculation for editor table
  const liveStartingVsCurrent = useMemo(() => {
    return calculateStartingVsCurrentSummary(assessmentColumns, topics, student.name);
  }, [assessmentColumns, topics, student.name]);

  const liveColumnAverages = useMemo(() => {
    return liveStartingVsCurrent.columnAverages;
  }, [liveStartingVsCurrent]);

  // Filtered topics for the table when searching a topic
  const filteredTopics = useMemo(() => {
    const q = topicSearchQuery.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter((t) => (t.topicName || '').toLowerCase().includes(q));
  }, [topics, topicSearchQuery]);

  // Query scores across all students when a topic search is entered
  const allTopicExamScores = useMemo(() => {
    if (!topicSearchQuery.trim()) return null;
    return searchStudentsTopicExamScores(topicSearchQuery, allStudents, reportsList);
  }, [topicSearchQuery, allStudents, reportsList]);

  if (!isOpen) return null;

  // Handle adding subjects
  const handleAddSubject = (newSub: string) => {
    const trimmed = newSub.trim();
    if (!trimmed) return;
    if (!subjects.includes(trimmed)) {
      const updated = [...subjects, trimmed];
      setSubjects(updated);
      setActiveSubject(trimmed);
      if (onUpdateStudentSubjects) {
        onUpdateStudentSubjects(student.id, updated);
      }
    }
    setIsAddingCustomSubject(false);
    setCustomSubjectInput('');
  };

  const handleRemoveSubject = (subToRemove: string) => {
    if (subjects.length <= 1) {
      alert('A student must have at least one active subject.');
      return;
    }
    if (confirm(`Remove "${subToRemove}" from ${student.name}'s subjects? Existing progress records will remain saved in database history.`)) {
      const updated = subjects.filter((s) => s !== subToRemove);
      setSubjects(updated);
      setActiveSubject(updated[0]);
      if (onUpdateStudentSubjects) {
        onUpdateStudentSubjects(student.id, updated);
      }
    }
  };

  // Quick Action: Create New Weekly Report
  const handleStartNewWeeklyReport = () => {
    setSelectedReportId('new');
    setPeriodType('weekly');
    const now = new Date();
    const first = now.getDate() - now.getDay() + 1; // Monday
    const dStart = new Date(new Date().setDate(first));
    const dEnd = new Date(new Date().setDate(first + 6));
    const sStr = dStart.toISOString().split('T')[0];
    const eStr = dEnd.toISOString().split('T')[0];
    setStartDate(sStr);
    setEndDate(eStr);
    setNumberOfClasses(2);
    setPeriodLabel(generateReportPeriodLabel('weekly', sStr, eStr));
    setSelectedWeeklyReportIds([]);
    setTopics([]);
    setFutureTopics([]);
    setAssessmentColumns(DEFAULT_ASSESSMENT_COLUMNS);
    setParentComment('');
    setPrivateTeacherNotes('');
    setSharedWithParent(true);
    setShareToken(generateSecureShareToken());
    setViewMode('edit');
  };

  // Quick Action: Create New Monthly Report
  const handleStartNewMonthlyReport = () => {
    setSelectedReportId('new');
    setPeriodType('monthly');
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const mKey = `${y}-${m}`;
    setMonthYear(mKey);
    setPeriodLabel(generateReportPeriodLabel('monthly', undefined, undefined, mKey));

    // Find weekly reports in this month
    const matchingWeeks = savedWeeklyReportsForSubject.filter((w) => {
      if (w.startDate) return w.startDate.startsWith(mKey);
      if (w.monthYear) return w.monthYear === mKey;
      return true;
    });

    const matchedWeekIds = matchingWeeks.map((w) => w.id);
    setSelectedWeeklyReportIds(matchedWeekIds);

    if (matchedWeekIds.length > 0) {
      const aggregated = aggregateWeeklyReportsForMonthlyReport(matchingWeeks);
      setTopics(aggregated.topics);
      setFutureTopics(aggregated.futureTopics);
      setAssessmentColumns(aggregated.assessmentColumns);
      setNumberOfClasses(aggregated.suggestedNumberOfClasses || 7);
    } else {
      setTopics([]);
      setFutureTopics([]);
      setAssessmentColumns(DEFAULT_ASSESSMENT_COLUMNS);
      setNumberOfClasses(7);
    }

    setParentComment('');
    setPrivateTeacherNotes('');
    setSharedWithParent(true);
    setShareToken(generateSecureShareToken());
    setViewMode('edit');
  };

  // Toggle Weekly Report Checkbox in Monthly Report Builder
  const handleToggleWeeklyReport = (weekId: string) => {
    const isCurrentlySelected = selectedWeeklyReportIds.includes(weekId);
    const newSelectedIds = isCurrentlySelected
      ? selectedWeeklyReportIds.filter((id) => id !== weekId)
      : [...selectedWeeklyReportIds, weekId];

    setSelectedWeeklyReportIds(newSelectedIds);

    // Re-aggregate from selected weeks
    const selectedWeeks = savedWeeklyReportsForSubject.filter((w) => newSelectedIds.includes(w.id));
    if (selectedWeeks.length > 0) {
      const aggregated = aggregateWeeklyReportsForMonthlyReport(selectedWeeks);
      setTopics(aggregated.topics);
      setFutureTopics(aggregated.futureTopics);
      setAssessmentColumns(aggregated.assessmentColumns);
      setNumberOfClasses(aggregated.suggestedNumberOfClasses || 7);
      setRefreshNotification(`Updated monthly report data from ${selectedWeeks.length} selected weekly records!`);
    } else {
      setNumberOfClasses(7);
      setRefreshNotification('All weekly reports deselected. You can input topics manually or re-select weekly records.');
    }
  };

  // Select All Weeks in month
  const handleSelectAllWeeks = () => {
    const allWeekIds = savedWeeklyReportsForSubject.map((w) => w.id);
    setSelectedWeeklyReportIds(allWeekIds);
    if (savedWeeklyReportsForSubject.length > 0) {
      const aggregated = aggregateWeeklyReportsForMonthlyReport(savedWeeklyReportsForSubject);
      setTopics(aggregated.topics);
      setFutureTopics(aggregated.futureTopics);
      setAssessmentColumns(aggregated.assessmentColumns);
      setNumberOfClasses(aggregated.suggestedNumberOfClasses || 7);
      setRefreshNotification(`Loaded all ${savedWeeklyReportsForSubject.length} weekly records into monthly synthesis.`);
    }
  };

  // Deselect All Weeks
  const handleDeselectAllWeeks = () => {
    setSelectedWeeklyReportIds([]);
    setRefreshNotification('Deselected all weekly records.');
  };

  // Topics and Assessments Manipulation
  const handleAddTopic = () => {
    const newTopic: TopicProgressItem = {
      id: generateId('TOP'),
      topicName: '',
      assessments: assessmentColumns.map((col, idx) => ({
        id: generateId('ASM'),
        name: col.name || `Exam ${idx + 1}`,
        percentage: 0,
      })),
      status: 'In Progress',
    };
    setTopics([...topics, newTopic]);
  };

  const handleUpdateTopicName = (topicId: string, name: string) => {
    setTopics(topics.map((t) => (t.id === topicId ? { ...t, topicName: name } : t)));
  };

  const handleUpdateTopicStatus = (topicId: string, status: TopicStatus) => {
    setTopics(topics.map((t) => (t.id === topicId ? { ...t, status } : t)));
  };

  const handleDeleteTopic = (topicId: string) => {
    setTopics(topics.filter((t) => t.id !== topicId));
  };

  const handleUpdateAssessmentScore = (
    topicId: string,
    assessmentIndex: number,
    field: 'score' | 'totalScore' | 'percentage' | 'name',
    value: any
  ) => {
    setTopics((prevTopics) =>
      prevTopics.map((topic) => {
        if (topic.id !== topicId) return topic;

        const updatedAssessments = [...(topic.assessments || [])];
        while (updatedAssessments.length <= assessmentIndex) {
          const colDef = assessmentColumns[updatedAssessments.length];
          updatedAssessments.push({
            id: generateId('ASM'),
            name: colDef ? colDef.name : `Exam ${updatedAssessments.length + 1}`,
            percentage: 0,
          });
        }

        const currentAsm = { ...updatedAssessments[assessmentIndex] };

        if (field === 'score') {
          const num = value === '' ? undefined : Number(value);
          currentAsm.score = isNaN(num as number) ? undefined : num;
          const autoPct = calculatePercentage(currentAsm.score, currentAsm.totalScore);
          if (autoPct !== undefined) {
            currentAsm.percentage = autoPct;
          }
        } else if (field === 'totalScore') {
          const num = value === '' ? undefined : Number(value);
          currentAsm.totalScore = isNaN(num as number) ? undefined : num;
          const autoPct = calculatePercentage(currentAsm.score, currentAsm.totalScore);
          if (autoPct !== undefined) {
            currentAsm.percentage = autoPct;
          }
        } else if (field === 'percentage') {
          const num = value === '' ? 0 : Number(value);
          currentAsm.percentage = Math.min(100, Math.max(0, isNaN(num) ? 0 : num));
        } else if (field === 'name') {
          currentAsm.name = String(value);
        }

        updatedAssessments[assessmentIndex] = currentAsm;

        const avg = calculateTopicAverage(updatedAssessments);

        return {
          ...topic,
          assessments: updatedAssessments,
          averagePercentage: avg,
        };
      })
    );
  };

  // Add Dynamic Assessment Column
  const handleAddAssessmentColumn = () => {
    const nextIndex = assessmentColumns.length + 1;
    const newCol: AssessmentColumnDef = {
      id: `col_${nextIndex}_${Date.now()}`,
      name: `Exam ${nextIndex}`,
    };
    setAssessmentColumns([...assessmentColumns, newCol]);

    setTopics((prev) =>
      prev.map((t) => ({
        ...t,
        assessments: [
          ...(t.assessments || []),
          {
            id: generateId('ASM'),
            name: newCol.name,
            percentage: 0,
          },
        ],
      }))
    );
  };

  // Rename Assessment Column
  const handleRenameColumn = (colId: string, newName: string) => {
    const colIdx = assessmentColumns.findIndex((c) => c.id === colId);
    setAssessmentColumns(assessmentColumns.map((c) => (c.id === colId ? { ...c, name: newName } : c)));

    if (colIdx !== -1) {
      setTopics((prev) =>
        prev.map((t) => {
          const updated = [...t.assessments];
          if (updated[colIdx]) {
            updated[colIdx] = { ...updated[colIdx], name: newName };
          }
          return { ...t, assessments: updated };
        })
      );
    }
  };

  // Remove Assessment Column
  const handleRemoveAssessmentColumn = (colId: string) => {
    if (assessmentColumns.length <= 1) {
      alert('You must have at least one assessment column.');
      return;
    }
    const colIdx = assessmentColumns.findIndex((c) => c.id === colId);
    setAssessmentColumns(assessmentColumns.filter((c) => c.id !== colId));

    if (colIdx !== -1) {
      setTopics((prev) =>
        prev.map((t) => {
          const updated = t.assessments.filter((_, idx) => idx !== colIdx);
          return {
            ...t,
            assessments: updated,
            averagePercentage: calculateTopicAverage(updated),
          };
        })
      );
    }
  };

  // Future Topics Management
  const handleAddFutureTopic = () => {
    const newItem: FutureTopicItem = {
      id: generateId('FUT'),
      topicName: '',
      priority: 'Medium',
      status: 'Planned',
    };
    setFutureTopics([...futureTopics, newItem]);
  };

  const handleUpdateFutureTopic = (id: string, field: keyof FutureTopicItem, value: any) => {
    setFutureTopics(futureTopics.map((f) => (f.id === id ? { ...f, [field]: value } : f)));
  };

  const handleDeleteFutureTopic = (id: string) => {
    setFutureTopics(futureTopics.filter((f) => f.id !== id));
  };

  // Calculations
  const overallAverage = useMemo(() => {
    return calculateSubjectAverage(topics);
  }, [topics]);

  const progressSummary = useMemo(() => {
    return calculateReportProgressSummary(topics);
  }, [topics]);

  // Construct current active report object
  const currentReportObject = useMemo<StudentProgressReport>(() => {
    const validTopics = topics.filter((t) => t.topicName.trim().length > 0);
    const validFuture = futureTopics.filter((f) => f.topicName.trim().length > 0);
    const finalClasses = numberOfClasses === '' ? (periodType === 'weekly' ? 2 : 7) : Number(numberOfClasses);
    const reportId = selectedReportId === 'new' ? generateId('REP') : selectedReportId;
    const now = new Date().toISOString();
    const existing = studentReportsForSubject.find((r) => r.id === selectedReportId);

    return {
      id: reportId,
      ownerUserId: student.ownerUserId,
      studentId: student.id,
      subject: activeSubject,
      periodType,
      periodLabel: periodLabel.trim() || generateReportPeriodLabel(periodType, startDate, endDate, monthYear),
      startDate: periodType === 'weekly' ? startDate : undefined,
      endDate: periodType === 'weekly' ? endDate : undefined,
      monthYear: periodType === 'monthly' ? monthYear : undefined,
      numberOfClasses: finalClasses,
      selectedWeeklyReportIds: periodType === 'monthly' ? selectedWeeklyReportIds : undefined,
      assessmentColumns,
      topics: validTopics,
      futureTopics: validFuture,
      overallAverage,
      quickParentNote: quickParentNote.trim() || undefined,
      parentComment: parentComment.trim() || undefined,
      privateTeacherNotes: privateTeacherNotes.trim() || undefined,
      sharedWithParent,
      shareToken: shareToken || existing?.shareToken || generateSecureShareToken(),
      sharedAt: existing?.sharedAt || (sharedWithParent ? now : undefined),
      createdAt: selectedReportId === 'new' ? now : (existing?.createdAt || now),
      updatedAt: now,
    };
  }, [
    selectedReportId,
    student,
    activeSubject,
    periodType,
    periodLabel,
    startDate,
    endDate,
    monthYear,
    numberOfClasses,
    selectedWeeklyReportIds,
    assessmentColumns,
    topics,
    futureTopics,
    overallAverage,
    quickParentNote,
    parentComment,
    privateTeacherNotes,
    sharedWithParent,
    shareToken,
    studentReportsForSubject,
  ]);

  // Save Report
  const handleSave = () => {
    const reportToSave = currentReportObject;
    console.log('[StudentProgressManager.tsx] handleSave triggered for report:', reportToSave);
    onSaveReport(reportToSave);
    setSelectedReportId(reportToSave.id);
    alert(`${periodType === 'monthly' ? 'Monthly' : 'Weekly'} Progress Report saved permanently! All data, calculations, and parent view links are updated.`);
  };

  const handleDeleteCurrentReport = () => {
    console.log('[StudentProgressManager.tsx] handleDeleteCurrentReport triggered for selectedReportId:', selectedReportId);
    if (selectedReportId === 'new') return;
    const isMonthly = periodType === 'monthly';
    const message = isMonthly
      ? 'Are you sure you want to delete this Monthly Progress Report? (Referenced weekly source reports will NOT be deleted).'
      : 'Are you sure you want to delete this Weekly Progress Report?';
    
    if (confirm(message)) {
      if (onDeleteReport) {
        onDeleteReport(selectedReportId);
      }
      setSelectedReportId('new');
    }
  };

  // Open Share Dialog
  const handleOpenShareModal = (targetReport?: StudentProgressReport) => {
    const rep = targetReport || currentReportObject;
    // Ensure it has a token
    if (!rep.shareToken) {
      rep.shareToken = generateSecureShareToken();
    }
    setShareModalTargetReport(rep);
    setIsShareModalOpen(true);
    setCopiedLinkToast(false);
  };

  // Copy Public Parent View Link
  const handleCopyShareLink = (token: string) => {
    const cleanToken = token || currentReportObject.shareToken || currentReportObject.id;
    const origin = window.location.origin;
    const shareUrl = `${origin}/progress/${cleanToken}`;
    
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedLinkToast(true);
      setTimeout(() => setCopiedLinkToast(false), 3000);
    }).catch(() => {
      prompt('Copy Parent View URL:', shareUrl);
    });
  };

  // Revoke Parent View Link
  const handleRevokeShareLink = (reportToRevoke: StudentProgressReport) => {
    if (confirm(`Revoke the parent link for this ${reportToRevoke.periodType} report? Parents will no longer be able to open or view this report online until you share it again.`)) {
      const updated: StudentProgressReport = {
        ...reportToRevoke,
        sharedWithParent: false,
        updatedAt: new Date().toISOString(),
      };
      onSaveReport(updated);
      setSharedWithParent(false);
      setShareModalTargetReport(updated);
      alert('Parent view link has been revoked. Access is now blocked.');
    }
  };

  // Generate New Share Link (Invalidate old URL)
  const handleRegenerateShareLink = (reportToRegenerate: StudentProgressReport) => {
    if (confirm('Generate a brand new Parent View link? This will permanently invalidate the old link.')) {
      const newToken = generateSecureShareToken();
      const updated: StudentProgressReport = {
        ...reportToRegenerate,
        shareToken: newToken,
        sharedWithParent: true,
        sharedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      onSaveReport(updated);
      setShareToken(newToken);
      setSharedWithParent(true);
      setShareModalTargetReport(updated);
      alert('New secure Parent View link generated!');
    }
  };

  // Filtered reports list for dropdown/sidebar
  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return studentReportsForSubject;
    return studentReportsForSubject.filter((r) => r.periodType === reportFilter);
  }, [studentReportsForSubject, reportFilter]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-5xl w-full my-4 overflow-hidden flex flex-col max-h-[92vh] print:max-h-none print:shadow-none print:border-none">
        
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-white">{student.name} — Progress Tracking</h3>
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 font-medium">
                  {student.grade}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Weekly progress reports serve as historical source records that feed directly into structured monthly reports.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            
            {/* Share With Parent Button */}
            <button
              type="button"
              onClick={() => handleOpenShareModal()}
              className="bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 text-xs font-bold px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              title="Share or manage Parent View link"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share with Parent</span>
            </button>

            {/* View Mode Toggle */}
            <div className="bg-slate-800 p-1 rounded-xl flex items-center text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === 'edit' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Editor</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === 'preview' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Parent View</span>
                </span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SUBJECT SELECTION BAR & QUICK ACTIONS                                    */}
        {/* ========================================================================= */}
        <div className="bg-slate-100/90 border-b border-slate-200 px-6 py-3 shrink-0 print:hidden flex flex-wrap items-center justify-between gap-3">
          
          {/* Subject Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>Subject:</span>
            </span>

            {subjects.map((sub) => (
              <div key={sub} className="inline-flex items-center group">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSubject(sub);
                    setSelectedReportId('new');
                  }}
                  className={`text-xs px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeSubject.toLowerCase() === sub.toLowerCase()
                      ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span>{sub}</span>
                </button>
                {subjects.length > 1 && (
                  <button
                    type="button"
                    title={`Remove ${sub}`}
                    onClick={() => handleRemoveSubject(sub)}
                    className="opacity-0 group-hover:opacity-100 -ml-2 hover:bg-rose-100 hover:text-rose-700 text-slate-400 rounded-full p-0.5 transition-all text-[10px]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}

            {/* Quick Add Custom Subject */}
            {!isAddingCustomSubject ? (
              <button
                type="button"
                onClick={() => setIsAddingCustomSubject(true)}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-white border border-dashed border-indigo-300 hover:border-indigo-500 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Add Subject</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-indigo-400 shadow-xs">
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. Science, Physics..."
                  value={customSubjectInput}
                  onChange={(e) => setCustomSubjectInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddSubject(customSubjectInput);
                    if (e.key === 'Escape') setIsAddingCustomSubject(false);
                  }}
                  className="text-xs px-2 py-0.5 w-32 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddSubject(customSubjectInput)}
                  className="bg-indigo-600 text-white text-[11px] font-bold px-2 py-1 rounded-lg hover:bg-indigo-700 cursor-pointer"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingCustomSubject(false)}
                  className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Quick Create Buttons & Report History Switcher */}
          <div className="flex items-center gap-2 flex-wrap">
            
            {/* Quick Create Weekly Report */}
            <button
              type="button"
              onClick={handleStartNewWeeklyReport}
              className="text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              title="Create a new historical weekly progress record"
            >
              <CalendarDays className="w-3.5 h-3.5 text-teal-600" />
              <span>+ Weekly Report</span>
            </button>

            {/* Quick Create Monthly Report */}
            <button
              type="button"
              onClick={handleStartNewMonthlyReport}
              className="text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              title="Create a monthly progress report by selecting existing weekly records"
            >
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>+ Monthly Report</span>
            </button>

            {/* Filter Pills */}
            <div className="flex items-center bg-white border border-slate-300 rounded-xl p-0.5 text-[11px] font-semibold text-slate-600">
              <button
                type="button"
                onClick={() => setReportFilter('all')}
                className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${reportFilter === 'all' ? 'bg-slate-800 text-white font-bold' : 'hover:text-slate-900'}`}
              >
                All ({studentReportsForSubject.length})
              </button>
              <button
                type="button"
                onClick={() => setReportFilter('weekly')}
                className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${reportFilter === 'weekly' ? 'bg-teal-700 text-white font-bold' : 'hover:text-slate-900'}`}
              >
                Weekly ({studentReportsForSubject.filter((r) => r.periodType === 'weekly').length})
              </button>
              <button
                type="button"
                onClick={() => setReportFilter('monthly')}
                className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${reportFilter === 'monthly' ? 'bg-indigo-700 text-white font-bold' : 'hover:text-slate-900'}`}
              >
                Monthly ({studentReportsForSubject.filter((r) => r.periodType === 'monthly').length})
              </button>
            </div>

            {/* Report Select Dropdown */}
            <select
              value={selectedReportId}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer max-w-[200px] truncate"
            >
              <option value="new">+ New Draft ({activeSubject})</option>
              {filteredReports.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.periodType === 'weekly' ? 'WEEK' : 'MONTH'}] {r.periodLabel}
                </option>
              ))}
            </select>

          </div>
        </div>

        {/* Refresh Toast Notification */}
        {refreshNotification && (
          <div className="bg-emerald-600 text-white px-6 py-2.5 text-xs font-semibold flex items-center justify-between shadow-inner animate-fade-in shrink-0">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-200" />
              <span>{refreshNotification}</span>
            </div>
            <button
              onClick={() => setRefreshNotification(null)}
              className="text-emerald-200 hover:text-white p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MAIN BODY: EDITOR OR PARENT VIEW PREVIEW                                 */}
        {/* ========================================================================= */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* ----------------------------------------------------------------------- */}
          {/* PARENT VIEW PREVIEW (Canonical Single Source of Truth)                 */}
          {/* ----------------------------------------------------------------------- */}
          {viewMode === 'preview' ? (
            <div className="max-w-4xl mx-auto space-y-6">
              
              {/* Share & Status Bar */}
              <div className="flex items-center justify-between gap-3 bg-indigo-50/80 border border-indigo-200 p-3.5 rounded-2xl print:hidden">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                    sharedWithParent
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}>
                    {sharedWithParent ? '🟢 Shared with Parent' : '⚪ Not Shared / Link Revoked'}
                  </span>
                  <span className="text-xs text-indigo-900 font-medium">
                    This preview is exactly what parents see online and in PDF exports.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenShareModal()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Manage Parent Link</span>
                </button>
              </div>

              {/* Canonical Parent View */}
              <ParentProgressReportView
                student={student}
                report={currentReportObject}
                allReports={reportsList}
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
              />
            </div>
          ) : (
            /* ----------------------------------------------------------------------- */
            /* EDITOR MODE                                                             */
            /* ----------------------------------------------------------------------- */
            <div className="space-y-6 max-w-4xl mx-auto">
              
              {/* Report Header Card */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full border ${
                      periodType === 'weekly'
                        ? 'bg-teal-50 text-teal-800 border-teal-200'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    }`}>
                      {periodType === 'weekly' ? 'Weekly Record' : 'Monthly Synthesis'}
                    </span>
                    <h3 className="font-bold text-base text-slate-900">
                      {activeSubject} Report Settings
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Share Status Badge & Quick Share */}
                    <button
                      type="button"
                      onClick={() => handleOpenShareModal()}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
                        sharedWithParent
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{sharedWithParent ? 'Shared Link Active' : 'Share Link'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Period Type Selection */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Report Frequency
                    </label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setPeriodType('weekly');
                          setNumberOfClasses(2);
                        }}
                        className={`text-xs font-bold py-1.5 rounded-lg transition-all cursor-pointer ${
                          periodType === 'weekly' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Weekly
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPeriodType('monthly');
                          setNumberOfClasses(7);
                        }}
                        className={`text-xs font-bold py-1.5 rounded-lg transition-all cursor-pointer ${
                          periodType === 'monthly' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Monthly
                      </button>
                    </div>
                  </div>

                  {/* Dates / Month Picker */}
                  {periodType === 'monthly' ? (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Month & Year
                      </label>
                      <input
                        type="month"
                        value={monthYear}
                        onChange={(e) => setMonthYear(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                          Start Date
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                          End Date
                        </label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Number of Classes */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Number of Classes
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="e.g. 2 or 7"
                      value={numberOfClasses}
                      onChange={(e) => setNumberOfClasses(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Period Label */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Display Period Label
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. August 2026 or August 24–30, 2026"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* =================================================================== */}
              {/* MONTHLY REPORT BUILDER: SOURCE WEEKLY REPORTS SELECTOR               */}
              {/* =================================================================== */}
              {periodType === 'monthly' && (
                <div className="bg-gradient-to-br from-indigo-50 to-slate-50 border border-indigo-200 rounded-2xl p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="font-extrabold text-sm text-indigo-950 flex items-center gap-2">
                        <Layers className="w-4 h-4 text-indigo-600" />
                        <span>Source Weekly Reports for this Month</span>
                      </h4>
                      <p className="text-xs text-indigo-900/80 mt-0.5">
                        Select which saved weekly reports feed into this monthly progress report.
                      </p>
                    </div>

                    {savedWeeklyReportsForSubject.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSelectAllWeeks}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={handleDeselectAllWeeks}
                          className="text-[11px] font-bold text-slate-500 hover:text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {savedWeeklyReportsForSubject.length === 0 ? (
                    <div className="bg-white/80 border border-dashed border-indigo-200 rounded-xl p-4 text-center space-y-2">
                      <p className="text-xs text-indigo-900 font-medium">
                        No saved weekly reports recorded for <strong>{activeSubject}</strong> yet.
                      </p>
                      <button
                        type="button"
                        onClick={handleStartNewWeeklyReport}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer"
                      >
                        <CalendarDays className="w-3.5 h-3.5" />
                        <span>Create First Weekly Report for {activeSubject}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {savedWeeklyReportsForSubject.map((week) => {
                        const isSelected = selectedWeeklyReportIds.includes(week.id);
                        return (
                          <div
                            key={week.id}
                            onClick={() => handleToggleWeeklyReport(week.id)}
                            className={`border rounded-xl p-3 flex items-start gap-3 cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-white border-indigo-500 ring-2 ring-indigo-200 shadow-2xs'
                                : 'bg-white/60 border-slate-200 hover:bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="pt-0.5">
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-indigo-600" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <strong className="text-xs text-slate-900 font-bold truncate">
                                  {week.periodLabel}
                                </strong>
                                <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200 shrink-0">
                                  {week.numberOfClasses || 2} classes
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {week.topics?.length || 0} topics • Avg: {week.overallAverage ? `${week.overallAverage}%` : '—'}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* =================================================================== */}
              {/* TOPICS & ASSESSMENTS EDITOR                                         */}
              {/* =================================================================== */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                      <span>Topics Covered & Assessment Scores</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Input raw test scores (e.g. 13/20, 16/20) or direct percentages. Progress calculates First to Latest difference.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddAssessmentColumn}
                      className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                      title="Add another assessment column (e.g. Exam 3, Quiz 2, Midterm)"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-slate-600" />
                      <span>+ Add Assessment Column</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddTopic}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>+ Add Topic</span>
                    </button>
                  </div>
                </div>

                {/* Topic Search Bar: Reveals student scores for all exams */}
                {topics.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-indigo-600 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={topicSearchQuery}
                          onChange={(e) => setTopicSearchQuery(e.target.value)}
                          placeholder="Search a topic to reveal all exam scores (e.g. Powers, Linear Equations)..."
                          className="w-full pl-9 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                        />
                        {topicSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setTopicSearchQuery('')}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                            title="Clear search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {topicSearchQuery && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg">
                            {filteredTopics.length} of {topics.length} topic{topics.length === 1 ? '' : 's'} in report
                          </span>
                          <button
                            type="button"
                            onClick={() => setTopicSearchQuery('')}
                            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                          >
                            Show All
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Academy-Wide Students Scores for this Topic */}
                    {topicSearchQuery.trim() && allTopicExamScores && allTopicExamScores.studentRecords.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <span className="font-semibold text-indigo-950">
                            Across all students:
                          </span>
                          <span className="font-bold text-indigo-700 bg-indigo-100/70 border border-indigo-200 px-2 py-0.5 rounded">
                            {allTopicExamScores.studentRecords.length} student{allTopicExamScores.studentRecords.length === 1 ? '' : 's'} assessed on "{topicSearchQuery.trim()}"
                          </span>
                          <span className="text-slate-400">•</span>
                          <span className="text-slate-600">
                            Avg: <strong className="text-indigo-900 font-mono">{allTopicExamScores.metrics.averageScore}%</strong>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setShowAllStudentsComparison(!showAllStudentsComparison)}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-white hover:bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>{showAllStudentsComparison ? 'Hide All Students Matrix' : 'Reveal All Students’ Exam Scores'}</span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllStudentsComparison ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    )}

                    {/* All Students Exam Scores Table */}
                    {topicSearchQuery.trim() && showAllStudentsComparison && allTopicExamScores && (
                      <div className="pt-3 border-t border-indigo-100 mt-2 space-y-2 bg-indigo-50/50 p-3 rounded-xl">
                        <div className="flex items-center justify-between">
                          <h5 className="font-bold text-xs text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                            <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Scores of Students Across All Exams for "{topicSearchQuery}"</span>
                          </h5>
                          <span className="text-[11px] text-slate-500">
                            {allTopicExamScores.studentRecords.length} student records found
                          </span>
                        </div>

                        <div className="overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-2xs">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                                <th className="py-2 px-3">Student</th>
                                <th className="py-2 px-2">Matching Topic</th>
                                {allTopicExamScores.distinctExamColumns.map((colName) => (
                                  <th key={colName} className="py-2 px-2 text-center">{colName}</th>
                                ))}
                                <th className="py-2 px-2 text-center">Trajectory</th>
                                <th className="py-2 px-2 text-center">Latest %</th>
                                <th className="py-2 px-2">Status</th>
                                <th className="py-2 px-3 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {allTopicExamScores.studentRecords.map((rec) => {
                                const isCurrent = rec.studentId === student.id;
                                const recStudent = allStudents.find((s) => s.id === rec.studentId);

                                return (
                                  <tr key={`${rec.studentId}_${rec.topicName}`} className={isCurrent ? 'bg-indigo-50/70 font-semibold' : 'hover:bg-slate-50'}>
                                    <td className="py-2 px-3">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-bold text-slate-900">{rec.studentName}</span>
                                        {isCurrent && (
                                          <span className="text-[9px] bg-indigo-600 text-white font-bold px-1.5 py-0.2 rounded">Current</span>
                                        )}
                                      </div>
                                      <span className="text-[10px] text-slate-500">{rec.studentGrade} • {rec.studentSubject}</span>
                                    </td>
                                    <td className="py-2 px-2">
                                      <span className="text-slate-800 font-medium">{rec.topicName}</span>
                                      <div className="text-[9px] text-slate-400">{rec.reportPeriodLabel}</div>
                                    </td>
                                    {allTopicExamScores.distinctExamColumns.map((colName) => {
                                      const exam = rec.exams.find((e) => e.columnName === colName);
                                      if (!exam || !exam.isRecorded) {
                                        return (
                                          <td key={colName} className="py-2 px-2 text-center text-slate-300 font-mono">
                                            —
                                          </td>
                                        );
                                      }
                                      return (
                                        <td key={colName} className="py-2 px-2 text-center">
                                          <span className={`font-mono font-bold text-[11px] px-1.5 py-0.5 rounded border ${getScoreRating(exam.percentage).badgeClass}`}>
                                            {exam.percentage}%
                                          </span>
                                          {exam.score !== undefined && exam.totalScore !== undefined && (
                                            <div className="text-[9px] text-slate-400 font-mono">{exam.score}/{exam.totalScore}</div>
                                          )}
                                        </td>
                                      );
                                    })}
                                    <td className="py-2 px-2 text-center">
                                      {rec.progressDiff !== undefined && rec.exams.filter((e) => e.isRecorded).length >= 2 ? (
                                        <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded ${
                                          rec.progressDiff > 0 ? 'bg-emerald-50 text-emerald-700' : rec.progressDiff < 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-50 text-slate-600'
                                        }`}>
                                          {rec.progressDiff > 0 ? `+${rec.progressDiff}%` : `${rec.progressDiff}%`}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400 text-[10px]">Initial</span>
                                      )}
                                    </td>
                                    <td className="py-2 px-2 text-center font-mono font-bold text-xs">
                                      {rec.latestScore !== undefined ? `${rec.latestScore}%` : '—'}
                                    </td>
                                    <td className="py-2 px-2">
                                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${getStatusBadgeClass(rec.status)}`}>
                                        {rec.status || 'In Progress'}
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      {!isCurrent && recStudent && onSelectStudent ? (
                                        <button
                                          type="button"
                                          onClick={() => onSelectStudent(recStudent)}
                                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                                        >
                                          Switch
                                        </button>
                                      ) : (
                                        <span className="text-slate-400 text-[10px]">Editing</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {topics.length === 0 ? (
                  <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-3">
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      {periodType === 'monthly'
                        ? 'Select one or more saved weekly reports above, or click "+ Add Topic" to add topics manually.'
                        : 'Click "+ Add Topic" to record topics covered (e.g. Fractions, Algebra) and input student test scores.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleAddTopic}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 bg-white border border-indigo-200 hover:bg-indigo-50 px-4 py-2 rounded-xl transition-all cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>+ Add First Topic</span>
                    </button>
                  </div>
                ) : filteredTopics.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2 p-4">
                    <p className="text-xs font-semibold text-slate-700">
                      No topics in this current report match "{topicSearchQuery}".
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Click below to add "{topicSearchQuery}" as a new topic to this report, or clear the search.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const newId = generateId('TOP');
                          const newTopic: TopicProgressItem = {
                            id: newId,
                            topicName: topicSearchQuery.trim(),
                            status: 'In Progress',
                            assessments: assessmentColumns.map((col, idx) => ({
                              id: generateId('ASM'),
                              name: col.name || `Exam ${idx + 1}`,
                              score: undefined,
                              totalScore: 20,
                              percentage: 0,
                            })),
                            averagePercentage: 0,
                          };
                          setTopics([...topics, newTopic]);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>+ Add "{topicSearchQuery}" to Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopicSearchQuery('')}
                        className="text-xs font-bold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        Clear Search
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                          <th className="py-3 px-4 rounded-l-xl min-w-[170px]">
                            Topic Name
                          </th>
                          {assessmentColumns.map((col) => (
                            <th key={col.id} className="py-3 px-3 min-w-[130px]">
                              <div className="flex items-center justify-between gap-1 group">
                                <input
                                  type="text"
                                  value={col.name}
                                  onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                                  className="font-bold text-slate-800 bg-transparent border-b border-transparent focus:border-indigo-500 focus:bg-white focus:outline-none px-1 py-0.5 rounded text-[11px] w-full"
                                />
                                {assessmentColumns.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAssessmentColumn(col.id)}
                                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 transition-opacity p-0.5"
                                    title="Remove column"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </th>
                          ))}
                          <th className="py-3 px-3 text-center min-w-[140px]">
                            <span className="flex items-center justify-center gap-1">
                              <span>Progress</span>
                              <span className="text-[10px] text-slate-400 font-normal normal-case">Latest − First</span>
                            </span>
                          </th>
                          <th className="py-3 px-3 text-center min-w-[90px]">
                            Average
                          </th>
                          <th className="py-3 px-2 min-w-[120px]">
                            Status
                          </th>
                          <th className="py-3 px-2 text-right rounded-r-xl w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTopics.map((topic) => {
                          const topicAvg = topic.averagePercentage ?? calculateTopicAverage(topic.assessments);
                          const rating = getScoreRating(topicAvg);
                          const analysis = calculateTopicProgressDiff(topic);

                          return (
                            <tr key={topic.id} className="hover:bg-slate-50/70 transition-colors">
                              {/* Topic Name Input */}
                              <td className="py-3 px-4">
                                <input
                                  type="text"
                                  placeholder="e.g. Fractions, Algebra"
                                  value={topic.topicName}
                                  onChange={(e) => handleUpdateTopicName(topic.id, e.target.value)}
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                />
                              </td>

                              {/* Dynamic Assessment Columns */}
                              {assessmentColumns.map((col, colIdx) => {
                                const asm = topic.assessments[colIdx] || { percentage: 0 };
                                return (
                                  <td key={col.id} className="py-3 px-3">
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="number"
                                          placeholder="Score"
                                          value={asm.score !== undefined ? asm.score : ''}
                                          onChange={(e) =>
                                            handleUpdateAssessmentScore(topic.id, colIdx, 'score', e.target.value)
                                          }
                                          className="w-12 bg-white border border-slate-300 rounded px-1.5 py-1 text-xs text-slate-800 text-center font-mono font-bold"
                                        />
                                        <span className="text-slate-400 text-xs">/</span>
                                        <input
                                          type="number"
                                          placeholder="Tot"
                                          value={asm.totalScore !== undefined ? asm.totalScore : ''}
                                          onChange={(e) =>
                                            handleUpdateAssessmentScore(topic.id, colIdx, 'totalScore', e.target.value)
                                          }
                                          className="w-12 bg-white border border-slate-300 rounded px-1.5 py-1 text-xs text-slate-800 text-center font-mono"
                                        />
                                      </div>
                                      
                                      {/* Calculated percentage badge */}
                                      <div className="flex items-center justify-between">
                                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${getScoreRating(asm.percentage).badgeClass}`}>
                                          {asm.percentage > 0 || asm.score !== undefined ? `${asm.percentage}%` : '—'}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                );
                              })}

                              {/* Live Progress Growth Trajectory */}
                              <td className="py-3 px-3 text-center">
                                {analysis.hasEnoughData && analysis.diffFormatted ? (
                                  <div className="space-y-0.5 flex flex-col items-center">
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-bold border ${analysis.badgeClass}`}>
                                      <span>{analysis.diffFormatted}</span>
                                      <span>{analysis.trendEmoji}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      {analysis.scoreSequenceText}
                                    </span>
                                  </div>
                                ) : analysis.validScores.length === 1 ? (
                                  <span className="text-[10px] text-slate-400 italic">1 score</span>
                                ) : (
                                  <span className="text-slate-400 font-mono text-xs">—</span>
                                )}
                              </td>

                              {/* Auto Topic Average */}
                              <td className="py-3 px-3 text-center">
                                {topicAvg !== undefined ? (
                                  <span className={`font-mono text-xs font-extrabold px-2 py-1 rounded-lg ${rating.badgeClass}`}>
                                    {topicAvg}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-mono text-xs">—</span>
                                )}
                              </td>

                              {/* Status Dropdown */}
                              <td className="py-3 px-2">
                                <select
                                  value={topic.status || 'In Progress'}
                                  onChange={(e) => handleUpdateTopicStatus(topic.id, e.target.value as TopicStatus)}
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-800 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                                >
                                  <option value="Planned">Planned</option>
                                  <option value="In Progress">In Progress</option>
                                  <option value="Completed">Completed</option>
                                  <option value="Needs Review">Needs Review</option>
                                </select>
                              </td>

                              {/* Delete Topic Button */}
                              <td className="py-3 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTopic(topic.id)}
                                  className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Delete Topic"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}

                        {/* Calculated Live Overall AVERAGE Row */}
                        <tr className="bg-slate-100/95 font-extrabold border-t-2 border-slate-300 text-slate-900">
                          <td className="py-3 px-4 font-black tracking-wider text-xs text-slate-900">
                            <span className="bg-slate-900 text-white px-2 py-0.5 rounded text-[11px] font-black mr-1.5">
                              AVERAGE
                            </span>
                          </td>

                          {/* Column Averages */}
                          {assessmentColumns.map((col, colIdx) => {
                            const colAvg = liveColumnAverages[colIdx]?.average;
                            return (
                              <td key={col.id} className="py-3 px-3">
                                {colAvg !== undefined ? (
                                  <span className={`inline-flex items-center gap-1 font-mono px-2 py-0.5 rounded text-[11px] font-black border ${getScoreRating(colAvg).badgeClass}`}>
                                    {colAvg}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-mono text-xs">—</span>
                                )}
                              </td>
                            );
                          })}

                          {/* Overall Progress from Starting Average to Current Average */}
                          <td className="py-3 px-3 text-center">
                            {liveStartingVsCurrent.hasMultipleAssessments && liveStartingVsCurrent.diffFormatted ? (
                              <div className="space-y-0.5 flex flex-col items-center">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-black border ${liveStartingVsCurrent.badgeClass}`}>
                                  <span>{liveStartingVsCurrent.diffFormatted}</span>
                                  <span>{liveStartingVsCurrent.trendEmoji}</span>
                                </span>
                                <span className="text-[10px] text-slate-500 font-mono">
                                  {liveStartingVsCurrent.startingAverage}% → {liveStartingVsCurrent.currentAverage}%
                                </span>
                              </div>
                            ) : liveStartingVsCurrent.hasData ? (
                              <span className="text-[10px] text-slate-400 italic">1 period</span>
                            ) : (
                              <span className="text-slate-400 font-mono text-xs">—</span>
                            )}
                          </td>

                          {/* Current Overall Average */}
                          <td className="py-3 px-3 text-center">
                            {liveStartingVsCurrent.currentAverage !== undefined ? (
                              <span className={`font-mono text-xs font-extrabold px-2 py-1 rounded-lg ${getScoreRating(liveStartingVsCurrent.currentAverage).badgeClass}`}>
                                {liveStartingVsCurrent.currentAverage}%
                              </span>
                            ) : (
                              <span className="text-slate-400 font-mono text-xs">—</span>
                            )}
                          </td>

                          {/* Status & Actions placeholder */}
                          <td className="py-3 px-2 text-slate-400 font-mono text-center text-xs">
                            —
                          </td>
                          <td className="py-3 px-2"></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* =================================================================== */}
              {/* FUTURE TOPICS / LEARNING PLAN EDITOR                                */}
              {/* =================================================================== */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <ListOrdered className="w-4 h-4 text-indigo-600" />
                      <span>Next Topics / Future Learning Plan</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Plan upcoming topics to guide your teaching and let parents know what's coming next.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddFutureTopic}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>+ Add Future Topic</span>
                  </button>
                </div>

                {futureTopics.length === 0 ? (
                  <div className="text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                    No future topics added yet. Click "+ Add Future Topic" to plan upcoming curriculum items.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {futureTopics.map((fut, idx) => (
                      <div key={fut.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>

                        <input
                          type="text"
                          placeholder="Topic Name (e.g. Quadratic Equations)"
                          value={fut.topicName}
                          onChange={(e) => handleUpdateFutureTopic(fut.id, 'topicName', e.target.value)}
                          className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-900 font-semibold"
                        />

                        <input
                          type="text"
                          placeholder="Brief Description or Key Focus (optional)"
                          value={fut.description || ''}
                          onChange={(e) => handleUpdateFutureTopic(fut.id, 'description', e.target.value)}
                          className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-700"
                        />

                        <select
                          value={fut.priority || 'Medium'}
                          onChange={(e) => handleUpdateFutureTopic(fut.id, 'priority', e.target.value as TopicPriority)}
                          className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-slate-800 font-medium cursor-pointer"
                        >
                          <option value="High">High Priority</option>
                          <option value="Medium">Medium</option>
                          <option value="Low">Low</option>
                        </select>

                        <select
                          value={fut.status || 'Planned'}
                          onChange={(e) => handleUpdateFutureTopic(fut.id, 'status', e.target.value as FutureTopicStatus)}
                          className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-slate-800 font-medium cursor-pointer"
                        >
                          <option value="Planned">Planned</option>
                          <option value="Next">Next</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleDeleteFutureTopic(fut.id)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* =================================================================== */}
              {/* QUICK NOTE FOR PARENTS (OPTIONAL 10-SEC PARENT SUMMARY)             */}
              {/* =================================================================== */}
              <div className="bg-gradient-to-r from-indigo-50/90 via-white to-blue-50/70 border border-indigo-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-950">
                        Quick Note for Parents (Optional)
                      </h4>
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full border border-indigo-200">
                        1–3 Sentences
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      A clear, positive, and actionable summary so parents can understand progress in ~10 seconds.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const note = generateSuggestedParentNote({
                          studentName: student.name,
                          periodType,
                          periodLabel,
                          columns: assessmentColumns,
                          topics,
                          futureTopics,
                          numberOfClasses: typeof numberOfClasses === 'number' ? numberOfClasses : undefined,
                        });
                        setQuickParentNote(note);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{quickParentNote ? 'Regenerate Suggestion' : 'Generate Suggested Note'}</span>
                    </button>
                    {quickParentNote && (
                      <button
                        type="button"
                        onClick={() => setQuickParentNote('')}
                        className="text-xs text-slate-500 hover:text-rose-600 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <textarea
                    rows={3}
                    placeholder="e.g. Your child has improved from a 65% starting average to an 85% current average (+20 percentage points). They are showing strong progress, with continued practice recommended in Geometry."
                    value={quickParentNote}
                    onChange={(e) => setQuickParentNote(e.target.value)}
                    className="w-full bg-white border border-indigo-200 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none leading-relaxed placeholder:text-slate-400"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span>💡 You can freely edit or replace this suggested note at any time before saving.</span>
                    <span className="font-mono text-slate-400">{quickParentNote.length} chars</span>
                  </div>
                </div>
              </div>

              {/* =================================================================== */}
              {/* COMMENTS & TEACHER NOTES                                            */}
              {/* =================================================================== */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Parent-Facing Note */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{periodType === 'monthly' ? 'Monthly' : 'Weekly'} Note for Parents</span>
                    </label>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      Visible to Parents
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    placeholder={`e.g. ${student.name} has shown steady improvement in algebra this period and is becoming more confident with multi-step problems.`}
                    value={parentComment}
                    onChange={(e) => setParentComment(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none leading-relaxed"
                  />
                </div>

                {/* Private Teacher Notes (NEVER SHOWN TO PARENTS) */}
                <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Private Teacher Notes (Confidential)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const summary = getStudentTeacherFocusNote(student, allReports || []);
                          if (summary.noteText) {
                            setPrivateTeacherNotes((prev) => 
                              prev ? `${prev}\n\n${summary.noteText}` : summary.noteText
                            );
                          }
                        }}
                        className="text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                        title="Auto-insert teacher focus note for topics scoring < 70% from the last 2 weeks"
                      >
                        <Sparkles className="w-3 h-3 text-amber-600" />
                        <span>Insert 2-week focus note</span>
                      </button>
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                        🔒 Teacher Only
                      </span>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    placeholder="e.g. Student needs additional support with negative numbers before advancing to quadratic equations."
                    value={privateTeacherNotes}
                    onChange={(e) => setPrivateTeacherNotes(e.target.value)}
                    className="w-full bg-white border border-amber-300 rounded-xl p-2.5 text-xs text-amber-950 focus:ring-2 focus:ring-amber-500 focus:outline-none leading-relaxed"
                  />
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Modal Footer Controls */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-center gap-3">
            {selectedReportId !== 'new' && (
              <button
                type="button"
                onClick={handleDeleteCurrentReport}
                className="text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-3 py-2 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete {periodType === 'monthly' ? 'Monthly' : 'Weekly'} Report</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm transition-all flex items-center gap-2 active:scale-98 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save {periodType === 'monthly' ? 'Monthly' : 'Weekly'} Report</span>
            </button>
          </div>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* PARENT VIEW SHARE & MANAGEMENT MODAL                                      */}
      {/* ========================================================================= */}
      {isShareModalOpen && shareModalTargetReport && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-5">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    Share Progress with Parents
                  </h3>
                  <p className="text-xs text-slate-500">
                    {student.name} • {shareModalTargetReport.subject} ({shareModalTargetReport.periodLabel})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sharing Status Box */}
            <div className={`p-4 rounded-2xl border ${
              shareModalTargetReport.sharedWithParent !== false
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                : 'bg-amber-50/80 border-amber-200 text-amber-950'
            }`}>
              <div className="flex items-center gap-2 font-bold text-xs">
                {shareModalTargetReport.sharedWithParent !== false ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Parent View Link is Active</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Parent View Link is Currently Revoked</span>
                  </>
                )}
              </div>
              <p className="text-xs mt-1 leading-relaxed opacity-90">
                {shareModalTargetReport.sharedWithParent !== false
                  ? 'Parents can open this link directly on any mobile phone, tablet, or desktop browser. No account registration or login required.'
                  : 'Parents trying to access this report link will receive a notification that the link is inactive. You can re-enable or generate a new link below.'}
              </p>
            </div>

            {/* Link Copy Field */}
            {shareModalTargetReport.sharedWithParent !== false && (
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Secure Parent View URL
                </label>
                
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-800 font-mono truncate select-all">
                    {`${window.location.origin}/progress/${shareModalTargetReport.shareToken || shareModalTargetReport.id}`}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(shareModalTargetReport.shareToken || shareModalTargetReport.id)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                  >
                    {copiedLinkToast ? (
                      <>
                        <Check className="w-4 h-4 text-white" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-white" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <a
                    href={`/progress/${shareModalTargetReport.shareToken || shareModalTargetReport.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-600 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <span>Test Parent View in new tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <span>ID: {(shareModalTargetReport.shareToken || shareModalTargetReport.id).substring(0, 12)}...</span>
                </div>
              </div>
            )}

            {/* Privacy Guarantee Note */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 space-y-1">
              <strong className="text-slate-900 block font-bold">🔒 Privacy & Confidentiality Guarantee:</strong>
              <p>
                The parent view strictly displays only this report's scores, learning progress, and teacher parent note. Private teacher notes, tutor dashboard, package finances, and other students are completely hidden and protected.
              </p>
            </div>

            {/* Link Management Actions */}
            <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {shareModalTargetReport.sharedWithParent !== false ? (
                  <button
                    type="button"
                    onClick={() => handleRevokeShareLink(shareModalTargetReport)}
                    className="text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-3 py-2 rounded-xl transition-colors cursor-pointer"
                  >
                    Revoke Link
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = {
                        ...shareModalTargetReport,
                        sharedWithParent: true,
                        updatedAt: new Date().toISOString(),
                      };
                      onSaveReport(updated);
                      setSharedWithParent(true);
                      setShareModalTargetReport(updated);
                    }}
                    className="text-xs font-bold text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 px-3 py-2 rounded-xl transition-colors cursor-pointer"
                  >
                    Re-enable Link
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleRegenerateShareLink(shareModalTargetReport)}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 px-3 py-2 rounded-xl transition-colors cursor-pointer"
                  title="Generate a new secure token and immediately invalidate previous URL"
                >
                  Generate New Link
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-xl hover:bg-slate-800 transition-colors"
              >
                Done
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
