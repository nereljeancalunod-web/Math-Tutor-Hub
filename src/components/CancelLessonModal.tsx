import React, { useState } from 'react';
import { AlertTriangle, X, Info, CheckCircle2 } from 'lucide-react';
import { Lesson, Student, AppSettings } from '../types';
import { formatDateDisplay, formatTime12h } from '../utils/calendar';

interface CancelLessonModalProps {
  isOpen: boolean;
  lesson: Lesson | null;
  student?: Student | null;
  settings: AppSettings;
  onClose: () => void;
  onConfirmCancel: (lessonId: string, reason?: string, refundPackage?: boolean) => void;
}

export const CancelLessonModal: React.FC<CancelLessonModalProps> = ({
  isOpen,
  lesson,
  student,
  settings,
  onClose,
  onConfirmCancel,
}) => {
  const [reason, setReason] = useState('');
  const [refundPackage, setRefundPackage] = useState(true);

  if (!isOpen || !lesson) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[CancelLessonModal.tsx] handleSubmit triggered:', {
      lessonId: lesson.id,
      reason: reason.trim() || undefined,
      refundPackage,
    });
    onConfirmCancel(lesson.id, reason.trim() || undefined, refundPackage);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="bg-rose-50 border-b border-rose-100 p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Cancel Scheduled Lesson</h3>
              <p className="text-xs text-slate-500">Are you sure you want to cancel this lesson?</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-rose-100/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Lesson Details Summary */}
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2.5 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <span className="font-bold text-slate-900 text-sm">{lesson.title}</span>
              <span className="px-2.5 py-0.5 rounded-full font-bold bg-slate-200 text-slate-700 text-[11px]">
                {lesson.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-slate-600">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Student</span>
                <strong className="text-slate-800">{student?.name || 'Unknown Student'}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Date & Time</span>
                <strong className="text-slate-800">
                  {formatDateDisplay(lesson.date)} • {formatTime12h(lesson.startTime)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Duration</span>
                <strong className="text-slate-800">{lesson.duration} hour(s)</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Payment Status</span>
                <strong className="text-emerald-700">{lesson.paymentStatus}</strong>
              </div>
            </div>
          </div>

          {/* Cancellation Rules Notice */}
          <div className="bg-blue-50/70 rounded-xl p-3.5 border border-blue-200 text-xs text-blue-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-blue-950">
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
              <span>What happens next:</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-blue-800 text-[11px] pl-1">
              <li>Status will change to <strong>Cancelled</strong> and remain in your history.</li>
              <li>The lesson will <strong>no longer appear as an upcoming active lesson</strong>.</li>
              <li>Payment status (<strong>{lesson.paymentStatus}</strong>) is safely preserved.</li>
              <li>Student will see the cancellation in their student portal.</li>
            </ul>
          </div>

          {/* Package Refund Toggle */}
          {lesson.packageDeduction && (
            <label className="flex items-start gap-3 p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={refundPackage}
                onChange={(e) => setRefundPackage(e.target.checked)}
                className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
              />
              <div className="text-xs">
                <span className="font-bold text-emerald-950 block">
                  Refund package balance ({lesson.duration} hr)
                </span>
                <span className="text-emerald-800 text-[11px]">
                  Ensure package hours are not deducted for this cancelled lesson.
                </span>
              </div>
            </label>
          )}

          {/* Optional Reason Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Cancellation Reason (Optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Student requested rescheduling, illness, tutor schedule change..."
              rows={2}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Keep Lesson Scheduled
            </button>
            <button
              type="submit"
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow-sm active:scale-98"
            >
              Confirm Cancellation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
