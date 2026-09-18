import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  DollarSign, 
  User as UserIcon, 
  Mail, 
  Clock, 
  Globe, 
  Save, 
  Check, 
  Download, 
  Upload, 
  ShieldCheck, 
  Cloud,
  Building2,
  KeyRound,
  Smartphone,
  Laptop,
  Copy,
  Video,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  RefreshCw,
  FileCheck
} from 'lucide-react';
import { AppSettings, Student, LessonPackage, Lesson, User, ScheduleProposal, StudentProgressReport } from '../types';
import { 
  authorizeGoogleCalendar, 
  disconnectGoogleCalendar, 
  hasGoogleCalendarAuth 
} from '../utils/googleCalendar';
import { BackupRestoreModal } from './BackupRestoreModal';

interface SettingsViewProps {
  currentUser?: User | null;
  settings: AppSettings;
  students: Student[];
  packages: LessonPackage[];
  lessons: Lesson[];
  proposals?: ScheduleProposal[];
  progressReports?: StudentProgressReport[];
  onSaveSettings: (settings: AppSettings) => void;
  onImportData: (data: { 
    students: Student[]; 
    packages: LessonPackage[]; 
    lessons: Lesson[]; 
    settings: AppSettings;
    proposals?: ScheduleProposal[];
    progressReports?: StudentProgressReport[];
  }, mode?: 'merge' | 'replace') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  settings,
  students,
  packages,
  lessons,
  proposals = [],
  progressReports = [],
  onSaveSettings,
  onImportData,
}) => {
  const [tutorName, setTutorName] = useState(currentUser?.name || settings.tutorName || 'Teacher');
  const [tutorEmail, setTutorEmail] = useState(currentUser?.email || settings.tutorEmail || '');
  const [businessName, setBusinessName] = useState(currentUser?.businessName || settings.businessName || 'Math Tutoring Academy');
  const [currency, setCurrency] = useState(settings.currency || '₱');
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode || 'PHP');
  const [defaultHourlyRate, setDefaultHourlyRate] = useState(settings.defaultHourlyRate || 350);
  const [timezone, setTimezone] = useState(settings.timezone || 'Asia/Manila');
  const [calendarId, setCalendarId] = useState(settings.calendarId || 'primary');
  const [gasWebAppUrl, setGasWebAppUrl] = useState(settings.gasWebAppUrl || '');
  const [savedMessage, setSavedMessage] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [isGoogleAuthed, setIsGoogleAuthed] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  // Backup & Recovery Modal State
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);

  useEffect(() => {
    setIsGoogleAuthed(hasGoogleCalendarAuth());
  }, []);

  const handleConnectGoogle = async () => {
    console.log('[SettingsView.tsx] handleConnectGoogle triggered');
    try {
      setIsConnectingGoogle(true);
      setGoogleAuthError(null);
      await authorizeGoogleCalendar();
      console.log('[SettingsView.tsx] handleConnectGoogle authorized successfully');
      setIsGoogleAuthed(true);
    } catch (err: any) {
      console.error('[SettingsView.tsx] handleConnectGoogle error:', err);
      setGoogleAuthError(err.message || 'Failed to authorize Google Calendar.');
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = () => {
    console.log('[SettingsView.tsx] handleDisconnectGoogle triggered');
    disconnectGoogleCalendar();
    setIsGoogleAuthed(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[SettingsView.tsx] handleSubmit triggered:', {
      tutorName,
      tutorEmail,
      businessName,
      currency,
      currencyCode,
      defaultHourlyRate,
      timezone,
    });
    const updated: AppSettings = {
      ...settings,
      ownerUserId: currentUser?.userId,
      adminEmail: tutorEmail.trim(),
      tutorName: tutorName.trim(),
      tutorEmail: tutorEmail.trim(),
      businessName: businessName.trim(),
      currency: currency.trim(),
      currencyCode: currencyCode.trim(),
      defaultHourlyRate: Number(defaultHourlyRate),
      defaultFee: Number(defaultHourlyRate),
      timezone: timezone.trim(),
      calendarId: calendarId.trim(),
      gasWebAppUrl: gasWebAppUrl.trim(),
    };
    onSaveSettings(updated);
    setSavedMessage(true);
    setTimeout(() => setSavedMessage(false), 3000);
  };

  const handleExportBackup = () => {
    console.log('[SettingsView.tsx] handleExportBackup triggered');
    const backupData = {
      version: '2.0-cloud-authenticated',
      appName: 'TutorFlow Academy Platform',
      ownerUserId: currentUser?.userId,
      user: currentUser,
      exportedAt: new Date().toISOString(),
      settings,
      students,
      packages,
      lessons,
      proposals,
      progressReports
    };

    const fileName = `tutorflow_backup_${currentUser?.userId || 'account'}_${new Date().toISOString().split('T')[0]}.json`;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', fileName);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    console.log('[SettingsView.tsx] handleExportBackup file downloaded:', fileName);
  };

  return (
    <div className="space-y-6 pb-16 font-sans">
      {/* Top Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <SettingsIcon className="w-5 h-5 text-indigo-600" />
              <span>Account & System Settings</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage your personal cloud credentials, automatic sync, and data download/upload recovery.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsBackupModalOpen(true)}
              className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 border border-indigo-200 shadow-2xs transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4 text-indigo-600" />
              <span>Backup & Recovery Center</span>
            </button>
          </div>
        </div>
      </div>

      {/* Account Cloud Status Banner */}
      <div className="bg-emerald-50 rounded-2xl p-5 border border-emerald-200 text-emerald-950 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-emerald-600 text-white rounded-xl shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm text-emerald-900">
                Persistent Account Cloud Database Connected
              </h3>
              <span className="bg-emerald-200 text-emerald-900 font-extrabold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                Permanent Storage
              </span>
            </div>
            <p className="text-xs text-emerald-800 mt-1 max-w-2xl">
              Logged in as <strong className="font-bold">{currentUser?.email}</strong>. All your student records, packages, lesson histories, and progress reports are permanently preserved in the cloud and shielded from app enhancements or browser resets.
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsBackupModalOpen(true)}
          className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download Offline Backup</span>
        </button>
      </div>

      {/* Main Settings Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Profile & Business */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-100 flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-indigo-600" />
            <span>Profile & Academy Details</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Tutor Name
              </label>
              <input
                type="text"
                required
                value={tutorName}
                onChange={(e) => setTutorName(e.target.value)}
                placeholder="e.g. Teacher Nerel Jean"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Tutor Email Address
              </label>
              <input
                type="email"
                required
                value={tutorEmail}
                onChange={(e) => setTutorEmail(e.target.value)}
                placeholder="nereljeancalunod@gmail.com"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Business / Academy Name
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Master Mathematics Academy"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Default Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Asia/Manila">Asia/Manila (GMT+8) — Philippines</option>
                <option value="Asia/Dubai">Asia/Dubai (GMT+4) — UAE</option>
                <option value="Asia/Riyadh">Asia/Riyadh (GMT+3) — Saudi Arabia</option>
                <option value="Asia/Singapore">Asia/Singapore (GMT+8)</option>
                <option value="Asia/Tokyo">Asia/Tokyo (GMT+9)</option>
                <option value="America/New_York">America/New_York (EST/EDT)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Pricing & Currency */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-100 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-indigo-600" />
            <span>Default Rates & Currency</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Currency Symbol
              </label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="₱, $, AED"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Currency Code (ISO)
              </label>
              <input
                type="text"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                placeholder="PHP, USD, AED"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Default Hourly Rate
              </label>
              <input
                type="number"
                value={defaultHourlyRate}
                onChange={(e) => setDefaultHourlyRate(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Google Calendar Integration */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-100 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Video className="w-4 h-4 text-indigo-600" />
              <span>Google Calendar & Real Google Meet Sync</span>
            </span>
            {isGoogleAuthed ? (
              <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                <Check className="w-3 h-3" /> Connected
              </span>
            ) : (
              <span className="text-xs bg-slate-100 text-slate-600 font-semibold px-2 py-0.5 rounded-full">
                Ready to Connect
              </span>
            )}
          </h2>

          <div className="bg-slate-50 p-4 rounded-xl space-y-3">
            <p className="text-xs text-slate-600">
              When connected, scheduling a lesson automatically generates real Google Meet video conference links and adds the event directly to your Google Calendar.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!isGoogleAuthed ? (
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  disabled={isConnectingGoogle}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isConnectingGoogle ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Connecting Google...</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-3.5 h-3.5" />
                      <span>Connect Google Calendar & Meet</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDisconnectGoogle}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs px-4 py-2 rounded-xl transition-colors cursor-pointer"
                >
                  Disconnect Google Calendar
                </button>
              )}
            </div>

            {googleAuthError && (
              <p className="text-xs text-rose-600 font-medium">{googleAuthError}</p>
            )}
          </div>
        </div>

        {/* Submit Bar */}
        <div className="flex items-center justify-between pt-2">
          {savedMessage ? (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Settings saved and cloud-synchronized successfully!
            </span>
          ) : (
            <span />
          )}

          <button
            type="submit"
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm px-6 py-2.5 rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </form>

      {/* Section 4: Data Backup & Recovery Center */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Download className="w-4 h-4 text-indigo-600" />
            <span>Account Data Download & Upload (Recovery Center)</span>
          </h2>
          <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Safe Recovery Protocol Active</span>
          </span>
        </div>

        <p className="text-xs text-slate-600">
          Even if you update the application, clear your computer cache, or switch devices, your accounts and histories will never be lost. You can also download a comprehensive JSON snapshot file of your entire database anytime and upload it whenever needed to recover your data instantly.
        </p>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-center">
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-bold block">Students</span>
            <span className="text-base font-extrabold text-slate-900">{students.length}</span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-bold block">Packages</span>
            <span className="text-base font-extrabold text-slate-900">{packages.length}</span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-bold block">Lessons</span>
            <span className="text-base font-extrabold text-slate-900">{lessons.length}</span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-bold block">Reports & Proposals</span>
            <span className="text-base font-extrabold text-slate-900">{progressReports.length + proposals.length}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={() => setIsBackupModalOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-2 transition-all shadow-xs cursor-pointer"
          >
            <Database className="w-4 h-4 text-indigo-200" />
            <span>Open Backup & Restore Center (Upload / Download)</span>
          </button>

          <button
            onClick={handleExportBackup}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 transition-colors shadow-2xs cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-400" />
            <span>Quick Download JSON</span>
          </button>
        </div>
      </div>

      {/* Backup & Restore Modal */}
      <BackupRestoreModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        currentUser={currentUser}
        settings={settings}
        students={students}
        packages={packages}
        lessons={lessons}
        proposals={proposals}
        progressReports={progressReports}
        onRestoreData={(restoredData, mode) => {
          onImportData(restoredData, mode);
        }}
      />
    </div>
  );
};
