import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Trash2, X} from 'lucide-react';
import type {Category, Payment, PaymentDirection, PaymentType} from '../types/expense';
import {roundMoney} from '../utils/currency';
import {getKarachiTime24, getKarachiToday, karachiDateTimeToTimestamp} from '../utils/dates';
import {ConfirmDialog} from './ConfirmDialog';

interface PaymentModalProps {
  open: boolean;
  initialDirection: PaymentDirection;
  initialDate?: string;
  editingPayment: Payment | null;
  paymentTypes: PaymentType[];
  categories: Category[];
  onClose: () => void;
  onSave: (data: {
    id?: string;
    type: PaymentDirection;
    amount: number;
    paymentTypeId: string;
    paymentTypeName: string;
    categoryId: string | null;
    categoryName: string;
    note: string;
    date: string;
    time: string;
    timestamp: number;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  open,
  initialDirection,
  initialDate,
  editingPayment,
  paymentTypes,
  categories,
  onClose,
  onSave,
  onDelete,
}) => {
  const [direction, setDirection] = useState<PaymentDirection>(initialDirection);
  const [amountStr, setAmountStr] = useState('');
  const [paymentTypeId, setPaymentTypeId] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const wasOpenRef = useRef(false);
  const lastEditIdRef = useRef<string | null>(null);

  const selectablePaymentTypes = useMemo(() => {
    const active = paymentTypes.filter((pt) => !pt.archived);
    if (
      editingPayment &&
      !active.some((pt) => pt.id === editingPayment.paymentTypeId)
    ) {
      const archivedMatch = paymentTypes.find((pt) => pt.id === editingPayment.paymentTypeId);
      if (archivedMatch) {
        return [...active, archivedMatch];
      }
      return [
        ...active,
        {
          id: editingPayment.paymentTypeId,
          name: editingPayment.paymentTypeName,
          openingBalance: 0,
          order: 999,
          archived: true,
          createdAt: 0,
        },
      ];
    }
    return active;
  }, [paymentTypes, editingPayment]);

  const selectableCategories = useMemo(() => {
    const active = categories.filter((c) => !c.archived);
    if (
      editingPayment?.categoryId &&
      !active.some((c) => c.id === editingPayment.categoryId)
    ) {
      const archivedMatch = categories.find((c) => c.id === editingPayment.categoryId);
      if (archivedMatch) return [...active, archivedMatch];
      return [
        ...active,
        {
          id: editingPayment.categoryId,
          name: editingPayment.categoryName,
          order: 999,
          archived: true,
          createdAt: 0,
        },
      ];
    }
    return active;
  }, [categories, editingPayment]);

  const hasOtherCategory = useMemo(
    () => selectableCategories.some((c) => c.name.trim().toLowerCase() === 'other'),
    [selectableCategories]
  );

  useEffect(() => {
    const currentEditId = editingPayment?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const switchedEntry = open && currentEditId !== lastEditIdRef.current;
    wasOpenRef.current = open;
    lastEditIdRef.current = currentEditId;

    if (!open || (!justOpened && !switchedEntry)) return;

    setError('');
    setConfirmDeleteOpen(false);
    setSaving(false);

    if (editingPayment) {
      setDirection(editingPayment.type);
      setAmountStr(String(editingPayment.amount));
      setPaymentTypeId(editingPayment.paymentTypeId);
      if (editingPayment.categoryId) {
        setCategoryId(editingPayment.categoryId);
      } else {
        const otherMatch = categories.find((c) => !c.archived && c.name.trim().toLowerCase() === 'other');
        setCategoryId(otherMatch?.id ?? '');
      }
      setNote(editingPayment.note);
      setDate(editingPayment.date);
      setTime(editingPayment.time);
    } else {
      const firstPt = paymentTypes.find((pt) => !pt.archived);
      const defaultCat =
        initialDirection === 'in'
          ? categories.find((c) => !c.archived && c.name.toLowerCase() === 'salary') ??
            categories.find((c) => !c.archived)
          : categories.find((c) => !c.archived && c.name.toLowerCase() === 'food') ??
            categories.find((c) => !c.archived);
      setDirection(initialDirection);
      setAmountStr('');
      setPaymentTypeId(firstPt?.id ?? '');
      setCategoryId(defaultCat?.id ?? '');
      setNote('');
      setDate(initialDate || getKarachiToday());
      setTime(getKarachiTime24());
    }
  }, [open, editingPayment, initialDirection, initialDate, paymentTypes, categories]);

  useEffect(() => {
    if (!open || confirmDeleteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmDeleteOpen, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedAmount = Number(amountStr.replace(/,/g, '').trim());
    if (!amountStr.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }
    if (parsedAmount > 999_999_999_999) {
      setError('Amount is too large. Please enter a smaller number.');
      return;
    }

    const chosenPt = selectablePaymentTypes.find((pt) => pt.id === paymentTypeId);
    if (!chosenPt) {
      setError('Please select a payment type.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please pick a valid date.');
      return;
    }

    const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : getKarachiTime24();
    const chosenCat = selectableCategories.find((c) => c.id === categoryId) ?? null;

    setSaving(true);
    try {
      await onSave({
        id: editingPayment?.id,
        type: direction,
        amount: roundMoney(parsedAmount),
        paymentTypeId: chosenPt.id,
        paymentTypeName: chosenPt.name,
        categoryId: chosenCat?.id ?? null,
        categoryName: chosenCat?.name ?? editingPayment?.categoryName ?? 'Other',
        note: note.trim(),
        date,
        time: safeTime,
        timestamp: karachiDateTimeToTimestamp(date, safeTime),
      });
      onClose();
    } catch {
      setError('Could not save this payment. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingPayment || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingPayment.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch {
      setError('Could not delete this payment.');
    } finally {
      setSaving(false);
    }
  };

  const isIn = direction === 'in';

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17241F]/45 backdrop-blur-[2px] sm:p-4 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-modal-title"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-[#E6E3D8] animate-sheet-up"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sheet handle for mobile */}
          <div className="sm:hidden pt-3 pb-1 flex justify-center">
            <div className="w-10 h-1 rounded-full bg-[#E6E3D8]" />
          </div>

          <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-[#E6E3D8]/70">
            <h2 id="payment-modal-title" className="text-lg font-bold text-[#17241F]">
              {editingPayment ? 'Edit payment' : isIn ? 'Add payment in' : 'Add payment out'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[#56635D] hover:bg-[#F6F5EF] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-5">
            {/* Direction switch */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F6F5EF] rounded-[14px]">
              <button
                type="button"
                onClick={() => setDirection('in')}
                className={`min-h-[44px] rounded-[10px] text-sm font-semibold transition-all ${
                  isIn
                    ? 'bg-[#12704A] text-white shadow-sm'
                    : 'text-[#56635D] hover:text-[#17241F]'
                }`}
              >
                + Payment in
              </button>
              <button
                type="button"
                onClick={() => setDirection('out')}
                className={`min-h-[44px] rounded-[10px] text-sm font-semibold transition-all ${
                  !isIn
                    ? 'bg-[#B3362B] text-white shadow-sm'
                    : 'text-[#56635D] hover:text-[#17241F]'
                }`}
              >
                - Payment out
              </button>
            </div>

            {/* Amount */}
            <div>
              <label htmlFor="pay-amount" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                Amount (PKR) *
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-4 text-[16px] font-bold text-[#56635D] pointer-events-none">
                  Rs
                </span>
                <input
                  id="pay-amount"
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0"
                  value={amountStr}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (/^[0-9,]*\.?[0-9]{0,2}$/.test(v)) {
                      setAmountStr(v);
                    }
                  }}
                  className="w-full min-h-[54px] pl-12 pr-4 rounded-[16px] bg-[#F6F5EF] border border-[#E6E3D8] text-[22px] font-bold text-[#17241F] tabular-nums placeholder:text-[#56635D]/50 focus:outline-none focus:border-[#0F5C45] focus:bg-white transition-colors"
                />
              </div>
            </div>

            {/* Payment Type */}
            <div>
              <span className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                Payment type *
              </span>
              {selectablePaymentTypes.length === 0 ? (
                <p className="text-sm text-[#B3362B]">
                  No active payment types. Please add one in Settings.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {selectablePaymentTypes.map((pt) => {
                    const active = pt.id === paymentTypeId;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => setPaymentTypeId(pt.id)}
                        className={`min-h-[44px] px-3 rounded-[12px] text-sm font-semibold border transition-all truncate ${
                          active
                            ? 'bg-[#0F5C45] border-[#0F5C45] text-white'
                            : 'bg-white border-[#E6E3D8] text-[#17241F] hover:border-[#0F5C45]/40'
                        }`}
                      >
                        {pt.name}{pt.archived ? ' (removed)' : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Category */}
            <div>
              <label htmlFor="pay-category" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                Category
              </label>
              <select
                id="pay-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[15px] font-medium text-[#17241F] focus:outline-none focus:border-[#0F5C45] focus:bg-white transition-colors"
              >
                {!hasOtherCategory && <option value="">Other</option>}
                {selectableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}{cat.archived ? ' (removed)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Note */}
            <div>
              <label htmlFor="pay-note" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                Note
              </label>
              <input
                id="pay-note"
                type="text"
                maxLength={160}
                placeholder="Write about this payment..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[15px] text-[#17241F] placeholder:text-[#56635D]/70 focus:outline-none focus:border-[#0F5C45] focus:bg-white transition-colors"
              />
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pay-date" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                  Date
                </label>
                <input
                  id="pay-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] font-medium text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="pay-time" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                  Time
                </label>
                <input
                  id="pay-time"
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] font-medium text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45] focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <p className="text-sm font-medium text-[#B3362B]" role="alert">
                {error}
              </p>
            )}

            <div className="pt-1 space-y-2.5 pb-safe">
              <button
                type="submit"
                disabled={saving || selectablePaymentTypes.length === 0}
                className={`w-full min-h-[52px] rounded-[16px] text-white text-[15px] font-bold transition-all active:scale-[0.99] disabled:opacity-60 ${
                  isIn ? 'bg-[#12704A] hover:bg-[#0E5A3B]' : 'bg-[#B3362B] hover:bg-[#9B2C22]'
                }`}
              >
                {saving
                  ? 'Saving...'
                  : editingPayment
                    ? 'Save changes'
                    : isIn
                      ? 'Save payment in'
                      : 'Save payment out'}
              </button>

              {editingPayment && onDelete && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="w-full min-h-[46px] rounded-[14px] text-[#B3362B] text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#B3362B]/8 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete payment
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete payment?"
        message="This payment will be permanently removed and your balances will be updated immediately."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
