import React from 'react';
import { 
  Calendar as CalendarIcon, 
  Users, 
  BookOpen, 
  PlusCircle, 
  ExternalLink, 
  Settings as SettingsIcon, 
  Code2, 
  GraduationCap, 
  Clock, 
  Calculator,
  LayoutDashboard,
  LogOut,
  Cloud,
  User as UserIcon,
  FileText
} from 'lucide-react';
import { ActiveTab, AppSettings, Student, User } from '../types';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  settings: AppSettings;
  currentUser?: User | null;
  students: Student[];
  selectedStudentId: string;
  setSelectedStudentId: (id: string) => void;
  onOpenScheduleModal: () => void;
  onOpenSettingsModal: () => void;
  onLogout?: () => void;
  isSyncing?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  settings,
  currentUser,
  students = [],
  selectedStudentId,
  setSelectedStudentId,
  onOpenScheduleModal,
  onOpenSettingsModal,
  onLogout,
  isSyncing = false,
}) => {
  const adminEmail = currentUser?.email || settings?.adminEmail || settings?.tutorEmail || 'tutor@example.com';
  const tutorDisplayName = currentUser?.name || settings?.tutorName || 'Tutor';
  const timezone = settings?.timezone || 'Asia/Manila';
  const currency = settings?.currency || '₱';
  const currencyCode = settings?.currencyCode || 'PHP';

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs font-sans">
      {/* Top micro status bar with user session, timezone, and cloud sync info */}
      <div className="bg-slate-900 text-slate-300 text-xs px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Account: <strong className="text-white">{tutorDisplayName}</strong>
            <span className="text-slate-400 hidden sm:inline">({adminEmail})</span>
          </span>

          <span className="flex items-center gap-1 text-slate-400">
            <Cloud className={`w-3.5 h-3.5 ${isSyncing ? 'text-amber-400 animate-spin' : 'text-emerald-400'}`} />
            <span className="text-slate-200 text-[11px]">
              {isSyncing ? 'Syncing cloud...' : 'Cloud Synced'}
            </span>
          </span>

          <span className="hidden md:flex items-center gap-1 text-slate-400">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            Timezone: <span className="text-slate-200">{timezone} (GMT+8)</span>
          </span>

          <span className="hidden lg:inline-block text-slate-400">
            Currency: <span className="text-slate-200 font-semibold">{currency} {currencyCode}</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Quick student portal switcher */}
          {students.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 text-xs hidden sm:inline">Portal Preview:</span>
              <select
                id="student-portal-select"
                aria-label="Select student for portal preview"
                value={selectedStudentId}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setActiveTab('student_portal');
                }}
                className="bg-slate-800 text-slate-200 text-xs rounded px-2 py-0.5 border border-slate-700 focus:outline-none focus:border-indigo-400"
              >
                {students
                  ?.filter((s) => s.status === 'Active')
                  ?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.grade})
                    </option>
                  ))}
              </select>
              <button
                id="view-portal-top-btn"
                onClick={() => setActiveTab('student_portal')}
                title="Open Student Portal View"
                className="text-indigo-300 hover:text-white transition-colors flex items-center gap-1 text-xs px-1.5 py-0.5 rounded bg-indigo-900/60 hover:bg-indigo-800 border border-indigo-700/50"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Portal</span>
              </button>
            </div>
          )}

          {/* Logout Button */}
          {onLogout && (
            <button
              id="navbar-logout-btn"
              onClick={onLogout}
              title="Log out of this account"
              className="flex items-center gap-1 text-xs font-semibold text-rose-300 hover:text-rose-100 hover:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-900/60 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Main navigation header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left Branding */}
          <div className="flex items-center gap-3">
            <div 
              onClick={() => setActiveTab('dashboard')} 
              className="cursor-pointer flex items-center gap-2.5 group"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center text-white shadow-sm shadow-indigo-200 group-hover:scale-105 transition-transform">
                <Calculator className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-lg text-slate-900 tracking-tight">
                    {currentUser?.businessName || settings.businessName || 'TutorFlow'}
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Cloud
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">Math Tutoring Management</p>
              </div>
            </div>
          </div>

          {/* Center Navigation Tabs */}
          <nav className="hidden lg:flex items-center gap-1">
            <button
              id="nav-tab-dashboard"
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'dashboard'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </button>

            <button
              id="nav-tab-calendar"
              onClick={() => setActiveTab('calendar')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'calendar'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <CalendarIcon className="w-4 h-4" />
              Calendar
            </button>

            <button
              id="nav-tab-students"
              onClick={() => setActiveTab('students')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'students'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Users className="w-4 h-4" />
              Students & Packages
            </button>

            <button
              id="nav-tab-lessons"
              onClick={() => setActiveTab('lessons')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'lessons'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Lessons Log
            </button>

            <button
              id="nav-tab-homework"
              onClick={() => setActiveTab('homework')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'homework'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-4 h-4 text-indigo-600" />
              <span>Homework Maker</span>
            </button>

            <button
              id="nav-tab-student-portal"
              onClick={() => setActiveTab('student_portal')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'student_portal'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              Student Portal
            </button>

            <button
              id="nav-tab-gas"
              onClick={() => setActiveTab('gas_deployment')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'gas_deployment'
                  ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Code2 className="w-4 h-4 text-emerald-600" />
              <span>Apps Script & Deploy</span>
            </button>
          </nav>

          {/* Right Action buttons */}
          <div className="flex items-center gap-2.5">
            <button
              id="btn-schedule-lesson-navbar"
              onClick={onOpenScheduleModal}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow-sm hover:shadow transition-all active:scale-98 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Schedule Lesson</span>
            </button>

            <button
              id="btn-settings-navbar"
              onClick={onOpenSettingsModal}
              title="Account & System Settings"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Sub-Navigation Bar */}
        <div className="lg:hidden flex items-center overflow-x-auto py-2 gap-1 border-t border-slate-100 no-scrollbar">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'dashboard' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab('calendar')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'calendar' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Calendar
          </button>
          <button
            onClick={() => setActiveTab('students')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'students' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Students
          </button>
          <button
            onClick={() => setActiveTab('lessons')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'lessons' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Lessons
          </button>
          <button
            onClick={() => setActiveTab('homework')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'homework' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Homework
          </button>
          <button
            onClick={() => setActiveTab('student_portal')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'student_portal' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Portal
          </button>
          <button
            onClick={() => setActiveTab('gas_deployment')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'gas_deployment' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Apps Script
          </button>
          <button
            onClick={onOpenSettingsModal}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              activeTab === 'settings' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Settings
          </button>
        </div>
      </div>
    </header>
  );
};
