import React, { useState, useEffect } from 'react';
import { X, Package as PackageIcon, DollarSign, Calendar as CalendarIcon, Clock, Sparkles } from 'lucide-react';
import { Student, LessonPackage, PaymentStatus, AppSettings } from '../types';
import { toDateInputValue } from '../utils/calendar';

interface PackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  preSelectedStudentId?: string;
  settings: AppSettings;
  onSavePackage: (pkg: LessonPackage) => void;
}

export const PackageModal: React.FC<PackageModalProps> = ({
  isOpen,
  onClose,
  students,
  preSelectedStudentId,
  settings,
  onSavePackage,
}) => {
  const activeStudents = students.filter((s) => s.status === 'Active');

  const [studentId, setStudentId] = useState<string>(
    preSelectedStudentId || (activeStudents[0]?.id || '')
  );
  const [packageName, setPackageName] = useState<string>('5-Hour Math Package');
  const [totalHours, setTotalHours] = useState<string | number>('5');
  const [price, setPrice] = useState<string | number>('1649');
  const [discount, setDiscount] = useState<string | number>('101');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('PAID');
  const [purchaseDate, setPurchaseDate] = useState<string>(toDateInputValue(new Date()));
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (preSelectedStudentId) {
      setStudentId(preSelectedStudentId);
    }
  }, [preSelectedStudentId, isOpen]);

  if (!isOpen) return null;

  // Preset package buttons for quick selection
  const applyPreset = (hours: number, pkgPrice: number, name: string, disc: number = 0) => {
    console.log('[PackageModal.tsx] applyPreset triggered:', { hours, pkgPrice, name, disc });
    setTotalHours(hours);
    setPrice(pkgPrice);
    setPackageName(name);
    setDiscount(disc);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[PackageModal.tsx] handleSubmit triggered:', {
      studentId,
      packageName,
      totalHours,
      price,
      discount,
      paymentStatus,
      purchaseDate,
    });
    if (!studentId) {
      console.warn('[PackageModal.tsx] handleSubmit aborted: no studentId selected');
      return;
    }

    const parsedHours = parseFloat(String(totalHours)) || 0;
    const parsedPrice = parseFloat(String(price)) || 0;
    const parsedDiscount = parseFloat(String(discount)) || 0;

    const newPkg: LessonPackage = {
      id: `PKG-${Date.now()}`,
      studentId,
      packageName: packageName.trim() || `${parsedHours}-Hour Package`,
      totalHours: parsedHours,
      usedHours: 0,
      remainingHours: parsedHours,
      price: parsedPrice,
      discount: parsedDiscount,
      paymentStatus,
      purchaseDate,
      status: 'Active',
      notes: notes.trim(),
    };

    console.log('[PackageModal.tsx] saving package payload:', newPkg);
    onSavePackage(newPkg);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <PackageIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Assign Lesson Package</h3>
              <p className="text-xs text-slate-400">Add custom package without erasing history</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Presets */}
        <div className="bg-indigo-50/70 border-b border-indigo-100 px-6 py-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 block mb-1.5">
            Quick Package Presets
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyPreset(5, 1649, '5-Hour Math Package', 101)}
              className="text-xs bg-white hover:bg-indigo-100/70 text-indigo-900 px-3 py-1 rounded-lg border border-indigo-200 font-semibold transition-colors"
            >
              5 Hours ({settings.currency}1,649)
            </button>
            <button
              type="button"
              onClick={() => applyPreset(10, 3149, '10-Hour Math Package', 351)}
              className="text-xs bg-white hover:bg-indigo-100/70 text-indigo-900 px-3 py-1 rounded-lg border border-indigo-200 font-semibold transition-colors"
            >
              10 Hours ({settings.currency}3,149)
            </button>
            <button
              type="button"
              onClick={() => applyPreset(20, 5999, '20-Hour Mastery Bundle', 1001)}
              className="text-xs bg-white hover:bg-indigo-100/70 text-indigo-900 px-3 py-1 rounded-lg border border-indigo-200 font-semibold transition-colors"
            >
              20 Hours ({settings.currency}5,999)
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Select Student <span className="text-rose-500">*</span>
            </label>
            <select
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
            >
              {activeStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.grade} • {s.subject})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Package Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              placeholder="e.g. 5-Hour Math Package"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Total Hours <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="number"
                  required
                  min="0.1"
                  step="any"
                  placeholder="e.g. 5"
                  value={totalHours}
                  onChange={(e) => setTotalHours(e.target.value)}
                  className="w-full pl-9 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-bold focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Package Price ({settings.currency}) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-400 text-sm font-semibold">
                  {settings.currency}
                </span>
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  placeholder="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full pl-8 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-bold focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="PAID">PAID (Fully Settled)</option>
                <option value="PENDING">PENDING (Bank transfer pending)</option>
                <option value="UNPAID">UNPAID</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Purchase Date
              </label>
              <input
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Package Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Paid via GCash ref #123456..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2 rounded-xl text-sm transition-all shadow-sm"
            >
              Assign Package
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
