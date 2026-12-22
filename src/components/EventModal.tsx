import React, {useEffect, useRef, useState} from 'react';
import {Trash2, X} from 'lucide-react';
import type {CalendarEvent} from '../types/expense';
import {ConfirmDialog} from './ConfirmDialog';

interface EventModalProps {
  open: boolean;
  initialDate: string;
  editingEvent: CalendarEvent | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    date: string;
    title: string;
    time: string;
    note: string;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const EventModal: React.FC<EventModalProps> = ({
  open,
  initialDate,
  editingEvent,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const wasOpenRef = useRef(false);
  const lastEditIdRef = useRef<string | null>(null);

  useEffect(() => {
    const currentEditId = editingEvent?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const switched = open && currentEditId !== lastEditIdRef.current;
    wasOpenRef.current = open;
    lastEditIdRef.current = currentEditId;

    if (!open || (!justOpened && !switched)) return;
    setError('');
    setConfirmDeleteOpen(false);
    setSaving(false);

    if (editingEvent) {
      setTitle(editingEvent.title);
      setDate(editingEvent.date);
      setTime(editingEvent.time);
      setNote(editingEvent.note);
    } else {
      setTitle('');
      setDate(initialDate);
      setTime('');
      setNote('');
    }
  }, [open, editingEvent, initialDate]);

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
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter an event title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please choose a valid date.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: editingEvent?.id,
        date,
        title: trimmed,
        time: /^\d{2}:\d{2}$/.test(time) ? time : '',
        note: note.trim(),
      });
      onClose();
    } catch {
      setError('Could not save this event. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingEvent || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingEvent.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch {
      setError('Could not delete this event.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17241F]/45 backdrop-blur-[2px] sm:p-4 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-modal-title"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-[#E6E3D8] animate-sheet-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sm:hidden pt-3 pb-1 flex justify-center">
            <div className="w-10 h-1 rounded-full bg-[#E6E3D8]" />
          </div>

          <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-[#E6E3D8]/70">
            <h2 id="event-modal-title" className="text-lg font-bold text-[#17241F]">
              {editingEvent ? 'Edit event' : 'Add event'}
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

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div>
              <label htmlFor="evt-title" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                Event title *
              </label>
              <input
                id="evt-title"
                type="text"
                maxLength={80}
                required
                placeholder="e.g. Utility bill due, Doctor visit"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[15px] font-medium text-[#17241F] placeholder:text-[#56635D]/70 focus:outline-none focus:border-[#0F5C45] focus:bg-white transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="evt-date" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                  Date
                </label>
                <input
                  id="evt-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] font-medium text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="evt-time" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                  Time (optional)
                </label>
                <input
                  id="evt-time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] font-medium text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="evt-note" className="block text-[13px] font-semibold text-[#17241F] mb-1.5">
                Note (optional)
              </label>
              <textarea
                id="evt-note"
                rows={3}
                maxLength={240}
                placeholder="Add details or a reminder note..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-4 py-3 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14.5px] text-[#17241F] placeholder:text-[#56635D]/70 focus:outline-none focus:border-[#0F5C45] focus:bg-white resize-none transition-colors"
              />
            </div>

            {error && (
              <p className="text-sm font-medium text-[#B3362B]" role="alert">
                {error}
              </p>
            )}

            <div className="pt-1 space-y-2.5 pb-safe">
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[50px] rounded-[16px] bg-[#0F5C45] text-white text-[15px] font-bold hover:bg-[#0B4634] active:scale-[0.99] transition-all disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingEvent ? 'Save changes' : 'Save event'}
              </button>

              {editingEvent && onDelete && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="w-full min-h-[46px] rounded-[14px] text-[#B3362B] text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#B3362B]/8 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete event
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete event?"
        message="This calendar event will be permanently removed from your device."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
