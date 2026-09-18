import React, { useState, useEffect } from 'react';
import { X, User, GraduationCap, Mail, BookOpen, FileText, Globe, MapPin, Sparkles, Check, Target, AlertTriangle } from 'lucide-react';
import { Student, StudentStatus, StudentProgressReport } from '../types';
import { generatePortalToken } from '../utils/storage';
import { 
  COUNTRIES_DATABASE, 
  findCountry, 
  resolveLocationTimeZone, 
  formatStudentLocation 
} from '../utils/locations';
import { getTimeZoneLabel } from '../utils/timezone';
import { getStudentTeacherFocusNote } from '../utils/progress';

interface StudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentToEdit?: Student | null;
  progressReports?: StudentProgressReport[];
  onSaveStudent: (student: Student) => void;
}

export const StudentModal: React.FC<StudentModalProps> = ({
  isOpen,
  onClose,
  studentToEdit,
  progressReports = [],
  onSaveStudent,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState('Grade 10');
  const [subject, setSubject] = useState('Mathematics');
  const [subjectsList, setSubjectsList] = useState<string[]>(['Mathematics']);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [notes, setNotes] = useState('');
  const [teacherFocusNote, setTeacherFocusNote] = useState('');
  const [status, setStatus] = useState<StudentStatus>('Active');

  // Location & Timezone fields
  const [countryCode, setCountryCode] = useState<string>('AE');
  const [cityName, setCityName] = useState<string>('Dubai');
  const [customCity, setCustomCity] = useState<string>('');
  const [isCustomCity, setIsCustomCity] = useState<boolean>(false);
  const [resolvedTz, setResolvedTz] = useState<string>('Asia/Dubai');

  useEffect(() => {
    if (studentToEdit) {
      setName(studentToEdit.name);
      setEmail(studentToEdit.email);
      setGrade(studentToEdit.grade);
      setSubject(studentToEdit.subject || 'Mathematics');
      const list = studentToEdit.subjects && studentToEdit.subjects.length > 0
        ? studentToEdit.subjects
        : [studentToEdit.subject || 'Mathematics'];
      setSubjectsList(list);
      setNotes(studentToEdit.notes || '');
      setTeacherFocusNote(studentToEdit.teacherFocusNote || '');
      setStatus(studentToEdit.status);

      // Restore location if available or fallback
      const c = findCountry(studentToEdit.countryCode || studentToEdit.country) || COUNTRIES_DATABASE[0];
      setCountryCode(c.code);
      setCityName(studentToEdit.city || c.defaultCity);
      const tz = studentToEdit.timeZone || resolveLocationTimeZone(c.name, studentToEdit.city || c.defaultCity);
      setResolvedTz(tz);
      setIsCustomCity(false);
      setCustomCity('');
    } else {
      setName('');
      setEmail('');
      setGrade('Grade 10');
      setSubject('Mathematics');
      setSubjectsList(['Mathematics']);
      setNotes('');
      setTeacherFocusNote('');
      setStatus('Active');

      // Default to UAE (Asia/Dubai) as prominent student international example
      setCountryCode('AE');
      setCityName('Dubai');
      setResolvedTz('Asia/Dubai');
      setIsCustomCity(false);
      setCustomCity('');
    }
  }, [studentToEdit, isOpen]);

  // Update resolved timezone whenever country or city changes
  const handleCountryChange = (newCode: string) => {
    console.log('[StudentModal.tsx] handleCountryChange triggered for code:', newCode);
    setCountryCode(newCode);
    const country = COUNTRIES_DATABASE.find((c) => c.code === newCode);
    if (country) {
      const defaultCity = country.defaultCity || country.cities?.[0]?.name || '';
      setCityName(defaultCity);
      setIsCustomCity(false);
      setCustomCity('');
      const tz = resolveLocationTimeZone(country.name, defaultCity);
      console.log('[StudentModal.tsx] handleCountryChange resolved timezone:', tz);
      setResolvedTz(tz);
    }
  };

  const handleCityChange = (newCity: string) => {
    console.log('[StudentModal.tsx] handleCityChange triggered for city:', newCity);
    if (newCity === '__custom__') {
      setIsCustomCity(true);
      return;
    }
    setIsCustomCity(false);
    setCityName(newCity);
    const country = COUNTRIES_DATABASE.find((c) => c.code === countryCode);
    if (country) {
      const tz = resolveLocationTimeZone(country.name, newCity);
      console.log('[StudentModal.tsx] handleCityChange resolved timezone:', tz);
      setResolvedTz(tz);
    }
  };

  const handleCustomCityChange = (val: string) => {
    console.log('[StudentModal.tsx] handleCustomCityChange triggered:', val);
    setCustomCity(val);
    const country = COUNTRIES_DATABASE.find((c) => c.code === countryCode);
    if (country) {
      const tz = resolveLocationTimeZone(country.name, val);
      setResolvedTz(tz);
    }
  };

  if (!isOpen) return null;

  const currentCountry = COUNTRIES_DATABASE.find((c) => c.code === countryCode) || COUNTRIES_DATABASE[0];
  const finalCity = isCustomCity ? customCity.trim() || currentCountry.defaultCity : cityName;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[StudentModal.tsx] handleSubmit triggered:', {
      name,
      email,
      grade,
      country: currentCountry.name,
      city: finalCity,
      resolvedTz,
      subjectsList,
    });
    if (!name.trim()) {
      console.warn('[StudentModal.tsx] handleSubmit aborted: Name is empty');
      return;
    }

    const finalSubjects = subjectsList.length > 0 ? subjectsList : [subject.trim() || 'Mathematics'];

    const student: Student = {
      id: studentToEdit ? studentToEdit.id : `STU-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      grade: grade.trim(),
      subject: finalSubjects[0],
      subjects: finalSubjects,
      notes: notes.trim(),
      teacherFocusNote: teacherFocusNote.trim() || undefined,
      portalToken: studentToEdit ? studentToEdit.portalToken : generatePortalToken(),
      status,
      country: currentCountry.name,
      countryCode: currentCountry.code,
      city: finalCity,
      timeZone: resolvedTz,
      createdAt: studentToEdit ? studentToEdit.createdAt : new Date().toISOString(),
    };

    console.log('[StudentModal.tsx] saving student payload:', student);
    onSaveStudent(student);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                {studentToEdit ? 'Edit Student Profile' : 'Add New Student'}
              </h3>
              <p className="text-xs text-slate-400">Set student location for automatic IANA time-zone scheduling</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Student Full Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kelly Santos"
                className="w-full pl-9 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Email Address (Optional)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. kelly.santos@gmail.com"
                className="w-full pl-9 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* ========================================================================= */}
          {/* STUDENT LOCATION & AUTOMATIC TIME ZONE DETERMINATION                     */}
          {/* ========================================================================= */}
          <div className="bg-indigo-50/70 border border-indigo-200/90 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-950 uppercase tracking-wide">
                <Globe className="w-4 h-4 text-indigo-600" />
                <span>Student Location & Time Zone</span>
              </div>
              <span className="text-[10px] font-bold text-indigo-700 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                Auto-assigned
              </span>
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              Select where your student is located. The application will automatically assign their IANA time zone so they never need to search for it.
            </p>

            {/* Quick Country Buttons */}
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                Popular Student Locations:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { code: 'AE', label: '🇦🇪 UAE' },
                  { code: 'PH', label: '🇵🇭 Philippines' },
                  { code: 'GB', label: '🇬🇧 UK' },
                  { code: 'US', label: '🇺🇸 USA' },
                  { code: 'CA', label: '🇨🇦 Canada' },
                  { code: 'AU', label: '🇦🇺 Australia' },
                  { code: 'SG', label: '🇸🇬 Singapore' },
                  { code: 'SA', label: '🇸🇦 Saudi Arabia' },
                  { code: 'QA', label: '🇶🇦 Qatar' },
                  { code: 'JP', label: '🇯🇵 Japan' },
                ].map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleCountryChange(item.code)}
                    className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-all cursor-pointer ${
                      countryCode === item.code
                        ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Country & City Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Country <span className="text-rose-500">*</span>
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                >
                  {COUNTRIES_DATABASE.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  City / Region <span className="text-rose-500">*</span>
                </label>
                {!isCustomCity ? (
                  <select
                    value={cityName}
                    onChange={(e) => handleCityChange(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    {currentCountry.cities && currentCountry.cities.map((city) => (
                      <option key={city.name} value={city.name}>
                        {city.name}
                      </option>
                    ))}
                    <option value="__custom__">+ Enter other city...</option>
                  </select>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customCity}
                      onChange={(e) => handleCustomCityChange(e.target.value)}
                      placeholder="Type city name..."
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setIsCustomCity(false)}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold px-2 py-1"
                    >
                      Preset
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Resolved IANA Timezone Display Banner */}
            <div className="bg-white rounded-xl p-3 border border-indigo-200/80 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-600 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Determined Time Zone:</span>
                </span>
                <span className="font-mono text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                  {resolvedTz}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {getTimeZoneLabel(resolvedTz)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Grade / Year Level <span className="text-rose-500">*</span>
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none cursor-pointer"
              >
                <option value="Grade 7">Grade 7</option>
                <option value="Grade 8">Grade 8</option>
                <option value="Grade 9">Grade 9</option>
                <option value="Grade 10">Grade 10</option>
                <option value="Grade 11 - STEM">Grade 11 (STEM / Pre-Cal)</option>
                <option value="Grade 11 - ABM">Grade 11 (ABM / Bus-Math)</option>
                <option value="Grade 12 - STEM">Grade 12 (Basic Calculus)</option>
                <option value="College / University">College / University</option>
                <option value="Custom Level">Custom Level</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentStatus)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none cursor-pointer"
              >
                <option value="Active">Active Student</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Enrolled Subjects <span className="text-rose-500">*</span>
            </label>
            <p className="text-[11px] text-slate-500 mb-2">
              Add multiple subjects for this student (e.g. Mathematics, Physics, Chemistry, Calculus):
            </p>

            {/* Quick Subjects Tags */}
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {['Mathematics', 'Algebra', 'Geometry', 'Trigonometry', 'Pre-Calculus', 'Calculus', 'Physics', 'Chemistry', 'Statistics'].map((preset) => {
                const isSelected = subjectsList.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        if (subjectsList.length > 1) {
                          setSubjectsList(subjectsList.filter((s) => s !== preset));
                        }
                      } else {
                        setSubjectsList([...subjectsList, preset]);
                      }
                    }}
                    className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset} {isSelected ? '✓' : '+'}
                  </button>
                );
              })}
            </div>

            {/* Active Selected Subject Badges */}
            <div className="bg-slate-50 border border-slate-300 rounded-xl p-2.5 space-y-2">
              <div className="flex flex-wrap gap-1.5 items-center">
                {subjectsList.map((sub, idx) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold px-2.5 py-1 rounded-lg"
                  >
                    <span>{sub}</span>
                    {subjectsList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSubjectsList(subjectsList.filter((_, i) => i !== idx))}
                        className="text-emerald-700 hover:text-emerald-950 font-bold hover:bg-emerald-200 rounded-full w-4 h-4 flex items-center justify-center cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {/* Custom Subject Input */}
              <div className="flex items-center gap-2 pt-1 border-t border-slate-200">
                <input
                  type="text"
                  value={newSubjectInput}
                  onChange={(e) => setNewSubjectInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (newSubjectInput.trim() && !subjectsList.includes(newSubjectInput.trim())) {
                        setSubjectsList([...subjectsList, newSubjectInput.trim()]);
                        setNewSubjectInput('');
                      }
                    }
                  }}
                  placeholder="Type custom subject and click Add..."
                  className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newSubjectInput.trim() && !subjectsList.includes(newSubjectInput.trim())) {
                      setSubjectsList([...subjectsList, newSubjectInput.trim()]);
                      setNewSubjectInput('');
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Private Tutor Notes (Not visible to student)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Weak in algebra manipulation; preparing for college entrance exams..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Teacher Focus Note (2-Week Low Score Insights) */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-amber-700" />
                <span>Teacher Focus Note (Improvement for Last 2 Weeks)</span>
              </label>
              {studentToEdit && progressReports && progressReports.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const summary = getStudentTeacherFocusNote(studentToEdit, progressReports);
                    setTeacherFocusNote(summary.noteText);
                  }}
                  className="text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                >
                  <Sparkles className="w-3 h-3 text-amber-600" />
                  <span>Auto-detect from scores</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-amber-800/90 leading-tight">
              Tells the teacher to focus on improving specific topics which have very low scores (&lt; 70%) from the last 2 weeks.
            </p>
            <textarea
              rows={2}
              value={teacherFocusNote}
              onChange={(e) => setTeacherFocusNote(e.target.value)}
              placeholder="e.g. Focus on improving Circular Trigonometry (55%) and Geometric Proofs (60%) — very low scores recorded from the last 2 weeks."
              className="w-full bg-white border border-amber-300 rounded-xl px-3.5 py-2 text-xs text-amber-950 focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2 rounded-xl text-sm transition-all shadow-sm cursor-pointer"
            >
              {studentToEdit ? 'Save Changes' : 'Add Student'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};

