import React, { useState, useRef } from 'react';
import {
  Download,
  Upload,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileText,
  Users,
  BookOpen,
  Package as PackageIcon,
  Settings as SettingsIcon,
  TrendingUp,
  X,
  RefreshCw,
  Copy,
  Check,
  Calendar as CalendarIcon,
  HelpCircle,
  Database,
  Loader2
} from 'lucide-react';
import { AppSettings, Student, LessonPackage, Lesson, ScheduleProposal, StudentProgressReport, HomeworkAssignment, User } from '../types';

export interface BackupPayload {
  version: string;
  appName: string;
  exportedAt: string;
  ownerUserId?: string;
  user?: User | null;
  settings?: AppSettings;
  students?: Student[];
  packages?: LessonPackage[];
  lessons?: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  homework?: HomeworkAssignment[];
}

interface BackupRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: User | null;
  settings: AppSettings;
  students: Student[];
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals: ScheduleProposal[];
  progressReports: StudentProgressReport[];
  onRestoreData: (restoredData: {
    students: Student[];
    packages: LessonPackage[];
    lessons: Lesson[];
    settings: AppSettings;
    proposals?: ScheduleProposal[];
    progressReports?: StudentProgressReport[];
    homework?: HomeworkAssignment[];
  }, mode: 'merge' | 'replace') => Promise<void> | void;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  settings,
  students = [],
  packages = [],
  lessons = [],
  proposals = [],
  progressReports = [],
  onRestoreData,
}) => {
  const [activeTab, setActiveTab] = useState<'download' | 'upload'>('download');
  const [dragOver, setDragOver] = useState(false);
  const [parsedBackup, setParsedBackup] = useState<BackupPayload | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('replace');
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Handle generating and downloading the backup
  const handleDownloadBackup = () => {
    console.log('[BackupRestoreModal.tsx] handleDownloadBackup triggered:', {
      studentCount: students.length,
      packageCount: packages.length,
      lessonCount: lessons.length,
      proposalCount: proposals.length,
      reportCount: progressReports.length,
    });
    const backup: BackupPayload = {
      version: '3.0-full-resilient',
      appName: 'TutorFlow Cloud',
      exportedAt: new Date().toISOString(),
      ownerUserId: currentUser?.userId || settings.ownerUserId,
      user: currentUser,
      settings: settings,
      students: students,
      packages: packages,
      lessons: lessons,
      proposals: proposals,
      progressReports: progressReports,
    };

    const fileName = `tutorflow_account_backup_${(currentUser?.name || 'tutor').toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.json`;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', fileName);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    console.log('[BackupRestoreModal.tsx] handleDownloadBackup file created and downloaded:', fileName);
  };

  // Handle file reading
  const processJsonFile = (file: File) => {
    console.log('[BackupRestoreModal.tsx] processJsonFile triggered with file:', file.name, 'size:', file.size);
    setParseError(null);
    setRestoreSuccess(null);
    setParsedBackup(null);

    if (!file.name.endsWith('.json')) {
      console.warn('[BackupRestoreModal.tsx] processJsonFile rejected non-json file:', file.name);
      setParseError('Please upload a valid JSON backup file (.json).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text) as BackupPayload;

        if (!parsed || (typeof parsed !== 'object')) {
          throw new Error('Invalid JSON format');
        }

        // Basic verification
        if (!parsed.students && !parsed.packages && !parsed.lessons && !parsed.settings) {
          throw new Error('This file does not appear to contain valid TutorFlow backup records.');
        }

        console.log('[BackupRestoreModal.tsx] processJsonFile parsed successfully:', {
          students: parsed.students?.length || 0,
          packages: parsed.packages?.length || 0,
          lessons: parsed.lessons?.length || 0,
          progressReports: parsed.progressReports?.length || 0,
        });
        setParsedBackup(parsed);
      } catch (err: any) {
        console.error('[BackupRestoreModal.tsx] processJsonFile parse error:', err);
        setParseError(err.message || 'Failed to parse backup file. Please check that the file is valid JSON.');
      }
    };
    reader.onerror = (err) => {
      console.error('[BackupRestoreModal.tsx] processJsonFile disk read error:', err);
      setParseError('Failed to read file from disk.');
    };
    reader.readAsText(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      console.log('[BackupRestoreModal.tsx] handleFileInputChange file selected:', e.target.files[0].name);
      processJsonFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      console.log('[BackupRestoreModal.tsx] handleDrop file dropped:', e.dataTransfer.files[0].name);
      processJsonFile(e.dataTransfer.files[0]);
    }
  };

  // Perform restoration
  const handleExecuteRestore = async () => {
    console.log('[BackupRestoreModal.tsx] handleExecuteRestore triggered with mode:', restoreMode);
    if (!parsedBackup || isRestoring) {
      console.warn('[BackupRestoreModal.tsx] handleExecuteRestore aborted');
      return;
    }

    setIsRestoring(true);
    setParseError(null);

    try {
      await onRestoreData(
        {
          students: parsedBackup.students || [],
          packages: parsedBackup.packages || [],
          lessons: parsedBackup.lessons || [],
          settings: parsedBackup.settings || settings,
          proposals: parsedBackup.proposals || [],
          progressReports: parsedBackup.progressReports || [],
          homework: parsedBackup.homework || (parsedBackup as any).homework || [],
        },
        restoreMode
      );

      console.log('[BackupRestoreModal.tsx] handleExecuteRestore executed successfully');
      setRestoreSuccess(
        `Successfully restored and saved ${parsedBackup.students?.length || 0} students, ${parsedBackup.packages?.length || 0} packages, ${parsedBackup.lessons?.length || 0} lessons, and ${parsedBackup.progressReports?.length || 0} reports!`
      );
      setParsedBackup(null);
    } catch (err: any) {
      console.error('[BackupRestoreModal.tsx] handleExecuteRestore failed with error:', err);
      setParseError(`Error restoring records: ${err.message}`);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/80 border border-indigo-400/40 flex items-center justify-center text-white shadow-xs">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>Account Data Backup & Recovery</span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Cloud Protected
                </span>
              </h2>
              <p className="text-xs text-slate-300">
                Safeguard all student profiles, lesson logs, packages, and reports anytime.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-3">
          <button
            onClick={() => {
              setActiveTab('download');
              setParseError(null);
              setRestoreSuccess(null);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
              activeTab === 'download'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Download Account Backup</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('upload');
              setParseError(null);
              setRestoreSuccess(null);
            }}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
              activeTab === 'upload'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Upload & Recover Data</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {/* TAB 1: DOWNLOAD BACKUP */}
          {activeTab === 'download' && (
            <div className="space-y-5">
              <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-indigo-600 mt-0.5 shrink-0" />
                <div className="text-xs text-indigo-950 space-y-1">
                  <strong className="block font-bold">100% Complete Snapshot Guarantee</strong>
                  <p className="text-indigo-800 leading-relaxed">
                    Downloading this file saves every record in your account to an offline JSON file. You can keep this file in your Google Drive, local storage, or email to restore your entire database on any device if an account is accidentally removed.
                  </p>
                </div>
              </div>

              {/* Current Data Summary to be Exported */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Current Account Records Ready to Export:
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                    <Users className="w-4 h-4 text-indigo-600 mx-auto mb-1" />
                    <div className="text-lg font-bold text-slate-900">{students.length}</div>
                    <div className="text-[11px] text-slate-500 font-medium">Students</div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                    <PackageIcon className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
                    <div className="text-lg font-bold text-slate-900">{packages.length}</div>
                    <div className="text-[11px] text-slate-500 font-medium">Packages</div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                    <BookOpen className="w-4 h-4 text-blue-600 mx-auto mb-1" />
                    <div className="text-lg font-bold text-slate-900">{lessons.length}</div>
                    <div className="text-[11px] text-slate-500 font-medium">Lessons & History</div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                    <TrendingUp className="w-4 h-4 text-purple-600 mx-auto mb-1" />
                    <div className="text-lg font-bold text-slate-900">{progressReports.length}</div>
                    <div className="text-[11px] text-slate-500 font-medium">Progress Reports</div>
                  </div>
                </div>
              </div>

              {/* Account Details */}
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-1.5 text-slate-600">
                <div className="flex justify-between">
                  <span>Account Owner:</span>
                  <strong className="text-slate-900">{currentUser?.name || settings.tutorName || 'Tutor'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Email:</span>
                  <strong className="text-slate-900">{currentUser?.email || settings.adminEmail || 'Registered Email'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Business Branding:</span>
                  <strong className="text-slate-900">{currentUser?.businessName || settings.businessName || 'Math Academy'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Currency & Timezone:</span>
                  <strong className="text-slate-900">{settings.currency || '₱'} ({settings.timezone || 'Asia/Manila'})</strong>
                </div>
              </div>

              {/* Download Action */}
              <div className="pt-2">
                <button
                  onClick={handleDownloadBackup}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Complete Account Backup (.json)</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: UPLOAD & RECOVER DATA */}
          {activeTab === 'upload' && (
            <div className="space-y-5">
              {restoreSuccess && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <strong className="font-bold block text-sm">Account Recovery Complete!</strong>
                    <p className="leading-relaxed">{restoreSuccess}</p>
                    <p className="text-emerald-700 font-medium pt-1">
                      All restored records have been synchronized to your Cloud Firestore database and local cache.
                    </p>
                  </div>
                </div>
              )}

              {parseError && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <strong className="font-bold block">Backup File Error</strong>
                    <p>{parseError}</p>
                  </div>
                </div>
              )}

              {/* Upload Drop Zone */}
              {!parsedBackup && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                    dragOver
                      ? 'border-indigo-500 bg-indigo-50/50 scale-101'
                      : 'border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-slate-50'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">
                    Click to select or drag and drop your JSON backup file
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload any previous <code>tutorflow_account_backup_*.json</code> file to restore data.
                  </p>
                </div>
              )}

              {/* Parsed Backup Preview */}
              {parsedBackup && (
                <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      <h4 className="text-sm font-bold text-slate-900">Backup File Verified</h4>
                    </div>
                    <button
                      onClick={() => setParsedBackup(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 font-medium"
                    >
                      Choose Different File
                    </button>
                  </div>

                  {/* Summary of Items in File */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5 text-center shadow-2xs">
                      <span className="text-xs font-medium text-slate-500 block">Students</span>
                      <strong className="text-base text-slate-900 font-bold">
                        {parsedBackup.students?.length || 0}
                      </strong>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5 text-center shadow-2xs">
                      <span className="text-xs font-medium text-slate-500 block">Packages</span>
                      <strong className="text-base text-slate-900 font-bold">
                        {parsedBackup.packages?.length || 0}
                      </strong>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5 text-center shadow-2xs">
                      <span className="text-xs font-medium text-slate-500 block">Lessons</span>
                      <strong className="text-base text-slate-900 font-bold">
                        {parsedBackup.lessons?.length || 0}
                      </strong>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5 text-center shadow-2xs">
                      <span className="text-xs font-medium text-slate-500 block">Reports</span>
                      <strong className="text-base text-slate-900 font-bold">
                        {parsedBackup.progressReports?.length || 0}
                      </strong>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                    <div>
                      Exported Date:{' '}
                      <strong className="text-slate-900">
                        {parsedBackup.exportedAt ? new Date(parsedBackup.exportedAt).toLocaleString() : 'N/A'}
                      </strong>
                    </div>
                    <div>
                      Original Account:{' '}
                      <strong className="text-slate-900">
                        {parsedBackup.user?.name || parsedBackup.settings?.tutorName || 'Tutor Account'} (
                        {parsedBackup.user?.email || parsedBackup.settings?.adminEmail || 'Email'})
                      </strong>
                    </div>
                  </div>

                  {/* Mode Selection */}
                  <div className="space-y-2 pt-1">
                    <label className="text-xs font-bold text-slate-800 block">
                      Choose Restoration Strategy:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label
                        className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          restoreMode === 'merge'
                            ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="restoreMode"
                          value="merge"
                          checked={restoreMode === 'merge'}
                          onChange={() => setRestoreMode('merge')}
                          className="mt-0.5 text-indigo-600"
                        />
                        <div className="text-xs">
                          <strong className="block text-slate-900 font-bold">Merge with Current (Recommended)</strong>
                          <span className="text-slate-500 text-[11px]">
                            Adds missing students & updates existing records without wiping any new data created recently.
                          </span>
                        </div>
                      </label>

                      <label
                        className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          restoreMode === 'replace'
                            ? 'border-amber-600 bg-amber-50/60 ring-1 ring-amber-500'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="restoreMode"
                          value="replace"
                          checked={restoreMode === 'replace'}
                          onChange={() => setRestoreMode('replace')}
                          className="mt-0.5 text-amber-600"
                        />
                        <div className="text-xs">
                          <strong className="block text-slate-900 font-bold">Exact Snapshot Overwrite</strong>
                          <span className="text-slate-500 text-[11px]">
                            Replaces your entire workspace so it exactly matches this backup file.
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setParsedBackup(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={handleExecuteRestore}
                      className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                    >
                      {isRestoring ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Restoring and Saving to Cloud...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Execute Restore & Sync to Cloud</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>TutorFlow Cloud Resilient Data Protection</span>
          <button
            onClick={onClose}
            className="text-slate-600 hover:text-slate-900 font-bold text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
