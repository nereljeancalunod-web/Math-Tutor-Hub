import React, { useState, useMemo } from 'react';
import { 
  FileText, 
  Sparkles, 
  Download, 
  Plus, 
  Trash2, 
  BookOpen, 
  User as UserIcon, 
  Calendar, 
  Clock, 
  CheckCircle, 
  AlertCircle, 
  Edit3, 
  Eye, 
  Layers, 
  Check, 
  ChevronDown, 
  ChevronUp, 
  FileDown,
  RefreshCw,
  Search,
  Filter
} from 'lucide-react';
import { 
  Student, 
  HomeworkAssignment, 
  HomeworkQuestion, 
  HomeworkTopicConfig, 
  AppSettings, 
  User 
} from '../types';
import { api } from '../utils/api';
import { exportHomeworkToWordFile } from '../utils/docxExport';

interface HomeworkViewProps {
  students: Student[];
  homeworkList: HomeworkAssignment[];
  onSaveHomework: (assignment: HomeworkAssignment) => Promise<void> | void;
  onDeleteHomework: (id: string) => Promise<void> | void;
  settings: AppSettings;
  currentUser?: User | null;
  preselectedStudentId?: string;
}

interface NewTopicInput {
  id: string;
  name: string;
  itemCount: number;
  difficulty: 'Easy' | 'Medium' | 'Challenging' | 'Mixed';
  notes: string;
}

export const HomeworkView: React.FC<HomeworkViewProps> = ({
  students,
  homeworkList = [],
  onSaveHomework,
  onDeleteHomework,
  settings,
  currentUser,
  preselectedStudentId,
}) => {
  // Mode: 'create' | 'detail' | 'history'
  const [activeSubTab, setActiveSubTab] = useState<'create' | 'history'>('create');
  const [selectedAssignment, setSelectedAssignment] = useState<HomeworkAssignment | null>(null);

  // Form State
  const [selectedStudentId, setSelectedStudentId] = useState<string>(preselectedStudentId || (students[0]?.id || ''));
  const [customStudentName, setCustomStudentName] = useState<string>('');
  const [subject, setSubject] = useState<string>('Mathematics');
  const [bookName, setBookName] = useState<string>('');
  const [bookUnitOrChapter, setBookUnitOrChapter] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [customInstructions, setCustomInstructions] = useState<string>(
    'Please show all mathematical derivations and calculations. Box your final answer.'
  );

  // Topics list with item counts
  const [topics, setTopics] = useState<NewTopicInput[]>([
    {
      id: 'topic_1',
      name: 'Solving Quadratic Equations by Factoring',
      itemCount: 4,
      difficulty: 'Mixed',
      notes: 'Include equations with leading coefficient a > 1 and word applications',
    },
    {
      id: 'topic_2',
      name: 'Quadratic Formula and Discriminant',
      itemCount: 4,
      difficulty: 'Medium',
      notes: 'Identify real vs complex roots and exact radical answers',
    },
  ]);

  // Generation state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generationSuccess, setGenerationSuccess] = useState<string | null>(null);

  // Export options state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportOption, setExportOption] = useState<'both' | 'worksheet_only' | 'solutions_only'>('both');

  // Search in History
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyStudentFilter, setHistoryStudentFilter] = useState<string>('all');

  // Question Accordion preview state
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});

  // Active student object
  const activeStudent = useMemo(() => {
    return students.find((s) => s.id === selectedStudentId);
  }, [students, selectedStudentId]);

  // When student selection changes, prefill subject if available
  const handleStudentChange = (id: string) => {
    setSelectedStudentId(id);
    const stu = students.find((s) => s.id === id);
    if (stu && stu.subjects && stu.subjects.length > 0) {
      setSubject(stu.subjects[0]);
    }
  };

  // Add Topic
  const handleAddTopic = () => {
    const newId = `topic_${Date.now()}`;
    setTopics((prev) => [
      ...prev,
      {
        id: newId,
        name: '',
        itemCount: 3,
        difficulty: 'Medium',
        notes: '',
      },
    ]);
  };

  // Remove Topic
  const handleRemoveTopic = (id: string) => {
    if (topics.length <= 1) return;
    setTopics((prev) => prev.filter((t) => t.id !== id));
  };

  // Update Topic field
  const handleUpdateTopic = (id: string, field: keyof NewTopicInput, val: any) => {
    setTopics((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  // Total items sum
  const totalItemsCount = useMemo(() => {
    return topics.reduce((sum, t) => sum + (Math.max(1, Number(t.itemCount) || 1)), 0);
  }, [topics]);

  // Generate Automatic Homework
  const handleGenerateHomework = async () => {
    setGenerationError(null);
    setGenerationSuccess(null);

    // Validation
    if (!bookName.trim()) {
      setGenerationError('Please specify the Reference Book name (e.g. Stewart Calculus, Larson Algebra, Singapore Math).');
      return;
    }

    const validTopics = topics.filter((t) => t.name.trim().length > 0);
    if (validTopics.length === 0) {
      setGenerationError('Please provide at least one valid topic name.');
      return;
    }

    const stuName = activeStudent ? activeStudent.name : customStudentName.trim() || 'Student';
    const stuGrade = activeStudent ? activeStudent.grade : '';

    setIsGenerating(true);

    try {
      const payloadTopics: HomeworkTopicConfig[] = validTopics.map((t) => ({
        id: t.id,
        name: t.name.trim(),
        itemCount: Math.max(1, Number(t.itemCount) || 3),
        difficulty: t.difficulty,
        notes: t.notes.trim() || undefined,
      }));

      const res = await api.generateHomework({
        studentId: activeStudent?.id || '',
        studentName: stuName,
        studentGrade: stuGrade,
        subject: subject.trim() || 'Mathematics',
        bookName: bookName.trim(),
        bookUnitOrChapter: bookUnitOrChapter.trim() || undefined,
        topics: payloadTopics,
        customInstructions: customInstructions.trim() || undefined,
        dueDate: dueDate || undefined,
      });

      if (res?.assignment) {
        await onSaveHomework(res.assignment);
        setSelectedAssignment(res.assignment);
        setGenerationSuccess(`Homework successfully generated with ${res.assignment.questions.length} problems!`);
        setActiveSubTab('detail' as any);
      }
    } catch (err: any) {
      console.error('Homework generation error:', err);
      setGenerationError(err.message || 'Failed to generate homework. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Export to Word File (.docx)
  const handleExportDocx = async (assignment: HomeworkAssignment) => {
    setIsExporting(true);
    try {
      await exportHomeworkToWordFile(assignment, {
        includeAnswerKey: exportOption === 'both',
        onlyAnswerKey: exportOption === 'solutions_only',
        tutorBusinessName: currentUser?.businessName || settings.businessName || 'TutorFlow Academy',
        tutorName: currentUser?.name || settings.tutorName || 'Private Tutor',
      });
    } catch (err: any) {
      console.error('Failed to export docx:', err);
      alert('Failed to generate Word document: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsExporting(false);
    }
  };

  // Toggle Solution Expand
  const toggleSolution = (qId: string) => {
    setExpandedSolutions((prev) => ({
      ...prev,
      [qId]: !prev[qId],
    }));
  };

  // Filtered History
  const filteredHistory = useMemo(() => {
    return homeworkList.filter((hw) => {
      const matchSearch =
        hw.title.toLowerCase().includes(historySearch.toLowerCase()) ||
        hw.studentName.toLowerCase().includes(historySearch.toLowerCase()) ||
        hw.bookName.toLowerCase().includes(historySearch.toLowerCase()) ||
        hw.subject.toLowerCase().includes(historySearch.toLowerCase()) ||
        hw.topics.some((t) => t.name.toLowerCase().includes(historySearch.toLowerCase()));

      const matchStudent =
        historyStudentFilter === 'all' || hw.studentId === historyStudentFilter;

      return matchSearch && matchStudent;
    });
  }, [homeworkList, historySearch, historyStudentFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <FileText className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Automatic Homework Maker
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-emerald-600" />
              AI Powered
            </span>
          </div>
          <p className="text-sm text-slate-600">
            Generate custom problem sets based on your student’s reference textbook and exact topic counts, then export directly to professional Microsoft Word (.docx) files.
          </p>
        </div>

        {/* View Switcher Buttons */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl self-start md:self-auto">
          <button
            id="tab-btn-create-homework"
            onClick={() => {
              setSelectedAssignment(null);
              setActiveSubTab('create');
            }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeSubTab === 'create' && !selectedAssignment
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            Create New
          </button>

          <button
            id="tab-btn-history-homework"
            onClick={() => {
              setActiveSubTab('history');
            }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeSubTab === 'history'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4 text-slate-500" />
            Assignment History
            {homeworkList.length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700 font-bold">
                {homeworkList.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 1. ASSIGNMENT DETAIL / REVIEW VIEW (When an assignment is open) */}
      {/* ------------------------------------------------------------- */}
      {selectedAssignment && (
        <div className="mb-8 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
                  <span>{selectedAssignment.subject}</span>
                  <span>•</span>
                  <span>Due: {selectedAssignment.dueDate}</span>
                </div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {selectedAssignment.title}
                </h2>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600">
                  <span className="flex items-center gap-1">
                    <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                    Student: <strong className="text-slate-800">{selectedAssignment.studentName}</strong>
                    {selectedAssignment.studentGrade && ` (${selectedAssignment.studentGrade})`}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                    Reference: <span className="font-semibold text-slate-800">{selectedAssignment.bookName}</span>
                    {selectedAssignment.bookUnitOrChapter && ` (${selectedAssignment.bookUnitOrChapter})`}
                  </span>
                  <span>•</span>
                  <span className="font-medium text-slate-700">
                    {selectedAssignment.questions.length} Questions ({selectedAssignment.totalPoints} Total Points)
                  </span>
                </div>
              </div>

              {/* Action Buttons: Export to Word */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center bg-slate-100 rounded-lg p-1 text-xs font-medium text-slate-700">
                  <button
                    onClick={() => setExportOption('both')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      exportOption === 'both' ? 'bg-white shadow-xs text-indigo-700 font-semibold' : 'hover:text-slate-900'
                    }`}
                  >
                    Worksheet + Key
                  </button>
                  <button
                    onClick={() => setExportOption('worksheet_only')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      exportOption === 'worksheet_only' ? 'bg-white shadow-xs text-indigo-700 font-semibold' : 'hover:text-slate-900'
                    }`}
                  >
                    Student Only
                  </button>
                  <button
                    onClick={() => setExportOption('solutions_only')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      exportOption === 'solutions_only' ? 'bg-white shadow-xs text-indigo-700 font-semibold' : 'hover:text-slate-900'
                    }`}
                  >
                    Solutions Only
                  </button>
                </div>

                <button
                  id="btn-export-word-file"
                  onClick={() => handleExportDocx(selectedAssignment)}
                  disabled={isExporting}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm shadow-sm hover:shadow transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Download className={`w-4 h-4 ${isExporting ? 'animate-bounce' : ''}`} />
                  <span>{isExporting ? 'Generating Word File...' : 'Export to Word (.docx)'}</span>
                </button>

                <button
                  onClick={() => setSelectedAssignment(null)}
                  className="px-3.5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Back to List
                </button>
              </div>
            </div>

            {/* Instructions */}
            {selectedAssignment.instructions && (
              <div className="mt-4 p-3.5 bg-slate-50 rounded-xl text-xs text-slate-700 border border-slate-100">
                <span className="font-semibold text-slate-900">Student Instructions: </span>
                {selectedAssignment.instructions}
              </div>
            )}

            {/* Questions List */}
            <div className="mt-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Problem Set & Solutions ({selectedAssignment.questions.length} Items)
              </h3>

              {selectedAssignment.questions.map((q, idx) => {
                const isExpanded = expandedSolutions[q.id] || false;
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-xs flex items-center justify-center">
                          {q.questionNumber || idx + 1}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              {q.topicName}
                            </span>
                            {q.difficulty && (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  q.difficulty === 'Easy'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : q.difficulty === 'Medium'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {q.difficulty}
                              </span>
                            )}
                            <span className="text-xs text-slate-500 font-medium">
                              [{q.points || 5} points]
                            </span>
                            {q.bookCitation && (
                              <span className="text-xs text-slate-400 italic">
                                ({q.bookCitation})
                              </span>
                            )}
                          </div>

                          {/* Problem Text */}
                          <p className="text-sm font-medium text-slate-900 leading-relaxed">
                            {q.questionText}
                          </p>

                          {/* Sub parts */}
                          {q.subQuestions && q.subQuestions.length > 0 && (
                            <div className="mt-2 pl-4 space-y-1 border-l-2 border-slate-200 text-xs text-slate-700">
                              {q.subQuestions.map((sub, sIdx) => (
                                <p key={sIdx}>{sub}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Toggle Solution */}
                      <button
                        onClick={() => toggleSolution(q.id)}
                        className="flex-shrink-0 flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            Hide Solution
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            View Solution
                          </>
                        )}
                      </button>
                    </div>

                    {/* Expandable Solution Area */}
                    {isExpanded && (
                      <div className="mt-4 pt-3 border-t border-slate-100 bg-slate-50/70 p-3.5 rounded-lg">
                        <div className="mb-2">
                          <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">
                            Final Answer:
                          </span>
                          <p className="text-sm font-bold text-slate-900 mt-0.5">
                            {q.answer || 'N/A'}
                          </p>
                        </div>
                        {q.stepByStepSolution && (
                          <div>
                            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                              Step-by-Step Worked Solution:
                            </span>
                            <div className="mt-1 text-xs text-slate-800 font-mono whitespace-pre-line leading-relaxed bg-white p-3 rounded border border-slate-200">
                              {q.stepByStepSolution}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. CREATE NEW HOMEWORK FORM                                    */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'create' && !selectedAssignment && (
        <div className="space-y-6">
          {generationError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Creation Error</p>
                <p>{generationError}</p>
              </div>
            </div>
          )}

          {generationSuccess && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Success</p>
                <p>{generationSuccess}</p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs flex items-center justify-center font-bold">1</span>
              Student & Curriculum Target
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Student Dropdown or Custom Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Select Student <span className="text-rose-500">*</span>
                </label>
                {students.length > 0 ? (
                  <select
                    id="homework-student-select"
                    value={selectedStudentId}
                    onChange={(e) => handleStudentChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.grade ? `(${s.grade})` : ''} - {s.subjects?.join(', ') || 'Math'}
                      </option>
                    ))}
                    <option value="custom">+ Other / Custom Student Name</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="e.g. Alex Johnson"
                    value={customStudentName}
                    onChange={(e) => setCustomStudentName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}

                {selectedStudentId === 'custom' && (
                  <input
                    type="text"
                    placeholder="Enter student's full name"
                    value={customStudentName}
                    onChange={(e) => setCustomStudentName(e.target.value)}
                    className="mt-2 w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Subject / Course <span className="text-rose-500">*</span>
                </label>
                <input
                  id="homework-subject-input"
                  type="text"
                  placeholder="e.g. Algebra II, Precalculus, AP Calculus"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Due Date */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Due Date
                </label>
                <input
                  id="homework-due-date-input"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Textbook Reference */}
            <div className="pt-4 border-t border-slate-100">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs flex items-center justify-center font-bold">2</span>
                Textbook Reference & Source
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Book Name / Reference Textbook <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <BookOpen className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      id="homework-book-name-input"
                      type="text"
                      placeholder="e.g. Stewart Calculus: Early Transcendentals 8th Ed, Larson Algebra II"
                      value={bookName}
                      onChange={(e) => setBookName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    AI references the question style, difficulty ladder, and terminology of this textbook.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Unit / Chapter / Section Reference (Optional)
                  </label>
                  <input
                    id="homework-book-unit-input"
                    type="text"
                    placeholder="e.g. Chapter 4: Applications of Derivatives, Section 4.3"
                    value={bookUnitOrChapter}
                    onChange={(e) => setBookUnitOrChapter(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Target specific sections, exercises, or chapter reviews.
                  </p>
                </div>
              </div>
            </div>

            {/* Topics and Number of Items */}
            <div className="pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs flex items-center justify-center font-bold">3</span>
                    Topics & Item Counts
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Define each topic and the exact number of questions to generate for each.
                  </p>
                </div>

                <span className="text-xs font-semibold px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full border border-indigo-200">
                  Total: {totalItemsCount} Questions
                </span>
              </div>

              <div className="space-y-3">
                {topics.map((t, idx) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 transition-colors"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                      {/* Topic Name */}
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Topic {idx + 1} Name
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Factoring Trinomials (ax² + bx + c)"
                          value={t.name}
                          onChange={(e) => handleUpdateTopic(t.id, 'name', e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      {/* Number of items */}
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Items
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={t.itemCount}
                          onChange={(e) =>
                            handleUpdateTopic(t.id, 'itemCount', Math.max(1, parseInt(e.target.value) || 1))
                          }
                          className="w-full px-3 py-2 bg-white rounded-lg border border-slate-300 text-sm text-slate-900 text-center font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>

                      {/* Difficulty */}
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Difficulty
                        </label>
                        <select
                          value={t.difficulty}
                          onChange={(e) => handleUpdateTopic(t.id, 'difficulty', e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-slate-300 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="Mixed">Mixed (Graduated)</option>
                          <option value="Easy">Easy (Foundational)</option>
                          <option value="Medium">Medium (Standard)</option>
                          <option value="Challenging">Challenging (Advanced)</option>
                        </select>
                      </div>

                      {/* Delete button */}
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveTopic(t.id)}
                          disabled={topics.length <= 1}
                          title="Remove topic"
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Specific focus / notes */}
                    <div className="mt-2.5">
                      <input
                        type="text"
                        placeholder="Optional focus notes (e.g. include word problem applications, avoid negative roots)"
                        value={t.notes}
                        onChange={(e) => handleUpdateTopic(t.id, 'notes', e.target.value)}
                        className="w-full px-3 py-1.5 bg-white rounded-lg border border-slate-200 text-xs text-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  id="btn-add-homework-topic"
                  onClick={handleAddTopic}
                  className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 px-3.5 py-2 rounded-lg border border-dashed border-indigo-300 hover:border-indigo-400 bg-indigo-50/50 hover:bg-indigo-50 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Another Topic</span>
                </button>
              </div>
            </div>

            {/* Custom Instructions */}
            <div className="pt-4 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Special Instructions for Student (Printed in Header)
              </label>
              <textarea
                rows={2}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="e.g. Show all work. No calculators for Section A. Box your final answers."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Submit / Generate Button */}
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                <span>Exports directly to Microsoft Word (.docx) with student workspace & answer keys</span>
              </div>

              <button
                id="btn-generate-homework-submit"
                type="button"
                onClick={handleGenerateHomework}
                disabled={isGenerating}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold text-sm px-7 py-3 rounded-xl shadow-md hover:shadow-lg transition-all disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>
                  {isGenerating
                    ? `Generating ${totalItemsCount} Problems with Gemini...`
                    : `Generate Automatic Homework (${totalItemsCount} Items)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 3. ASSIGNMENT HISTORY / SAVED LIBRARY                          */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'history' && !selectedAssignment && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Saved Homework Assignments ({homeworkList.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Browse previous problem sets or export them anytime to Microsoft Word (.docx).
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search by topic, book, or student..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="pl-9 pr-3.5 py-1.5 text-xs rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-52"
                  />
                </div>

                <select
                  value={historyStudentFilter}
                  onChange={(e) => setHistoryStudentFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="all">All Students</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-700">No Homework Assignments Found</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                  {historySearch || historyStudentFilter !== 'all'
                    ? 'No assignments match your search criteria.'
                    : 'You haven’t generated any homework assignments yet. Create your first problem set now!'}
                </p>
                <button
                  onClick={() => setActiveSubTab('create')}
                  className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Homework</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredHistory.map((hw) => (
                  <div
                    key={hw.id}
                    className="flex flex-col justify-between p-5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-xs transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {hw.subject}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Due: {hw.dueDate}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 line-clamp-1">
                        {hw.title}
                      </h3>

                      <div className="mt-2 space-y-1 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Student: <strong className="text-slate-800">{hw.studentName}</strong></span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                          <span className="truncate">Ref: {hw.bookName}</span>
                        </p>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1">
                        {hw.topics.map((t, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium truncate max-w-[150px]"
                          >
                            {t.name} ({t.itemCount})
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        {hw.questions.length} Items ({hw.totalPoints} pts)
                      </span>

                      <div className="flex items-center gap-1.5">
                        {/* Word Export */}
                        <button
                          onClick={() => handleExportDocx(hw)}
                          title="Export to Word (.docx)"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Word</span>
                        </button>

                        {/* View Details */}
                        <button
                          onClick={() => setSelectedAssignment(hw)}
                          title="View problems and solutions"
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => {
                            if (window.confirm(`Delete homework assignment "${hw.title}"?`)) {
                              onDeleteHomework(hw.id);
                            }
                          }}
                          title="Delete assignment"
                          className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
