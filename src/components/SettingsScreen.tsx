import React, {useMemo, useRef, useState} from 'react';
import {
  BookOpen,
  Check,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CalendarEvent,
  Category,
  DateRange,
  ImportResult,
  Payment,
  PaymentType,
} from '../types/expense';
import {roundMoney} from '../utils/currency';
import {getHijriDate, getMonthRange} from '../utils/dates';
import {exportToExcel, exportToPDF} from '../utils/exportBackup';
import {ConfirmDialog} from './ConfirmDialog';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsScreenProps {
  todayStr: string;
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  events: CalendarEvent[];
  settings: AppSettings;
  totalBalance: number;
  onUpdateHijriOffset: (offset: AppSettings['hijriOffset']) => Promise<void>;
  onAddPaymentType: (name: string) => Promise<void>;
  onRenamePaymentType: (id: string, name: string) => Promise<void>;
  onUpdateOpeningBalance: (id: string, amount: number) => Promise<void>;
  onRemovePaymentType: (id: string) => Promise<void>;
  onAddCategory: (name: string) => Promise<void>;
  onRenameCategory: (id: string, name: string) => Promise<void>;
  onRemoveCategory: (id: string) => Promise<void>;
  onImportBackup: (file: File) => Promise<ImportResult>;
  onOpenHadith: () => void;
  onNotify: (msg: string) => void;
}

const OFFSETS: Array<AppSettings['hijriOffset']> = [-2, -1, 0, 1, 2];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  todayStr,
  payments,
  paymentTypes,
  categories,
  events,
  settings,
  totalBalance,
  onUpdateHijriOffset,
  onAddPaymentType,
  onRenamePaymentType,
  onUpdateOpeningBalance,
  onRemovePaymentType,
  onAddCategory,
  onRenameCategory,
  onRemoveCategory,
  onImportBackup,
  onOpenHadith,
  onNotify,
}) => {
  const activePaymentTypes = useMemo(
    () => paymentTypes.filter((pt) => !pt.archived),
    [paymentTypes]
  );
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived),
    [categories]
  );

  // Opening balance drafts so typing feels responsive
  const [openingDrafts, setOpeningDrafts] = useState<Record<string, string>>({});

  // Payment type CRUD state
  const [newPtName, setNewPtName] = useState('');
  const [editingPtId, setEditingPtId] = useState<string | null>(null);
  const [editingPtName, setEditingPtName] = useState('');
  const [ptToRemove, setPtToRemove] = useState<PaymentType | null>(null);
  const [ptError, setPtError] = useState('');

  // Category CRUD state
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [catToRemove, setCatToRemove] = useState<Category | null>(null);
  const [catError, setCatError] = useState('');

  // Export & Backup state
  const [exportScope, setExportScope] = useState<'all' | 'range'>('all');
  const [exportStart, setExportStart] = useState(() => getMonthRange(todayStr).start);
  const [exportEnd, setExportEnd] = useState(todayStr);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hijriPreview = useMemo(
    () => getHijriDate(todayStr, settings.hijriOffset),
    [todayStr, settings.hijriOffset]
  );

  const selectedRange: DateRange | null = useMemo(() => {
    if (exportScope === 'all') return null;
    const start = exportStart <= exportEnd ? exportStart : exportEnd;
    const end = exportStart <= exportEnd ? exportEnd : exportStart;
    return {start, end};
  }, [exportScope, exportStart, exportEnd]);

  const handleSaveOpening = async (pt: PaymentType) => {
    const raw = openingDrafts[pt.id];
    if (raw === undefined) return;
    setPtError('');
    const cleaned = raw.replace(/,/g, '').trim();
    const num = cleaned === '' ? 0 : Number(cleaned);
    if (!Number.isFinite(num) || Math.abs(num) > 999_999_999_999) {
      setPtError(`Enter a valid opening balance for ${pt.name}.`);
      setOpeningDrafts((prev) => {
        const copy = {...prev};
        delete copy[pt.id];
        return copy;
      });
      return;
    }
    const rounded = roundMoney(num);
    if (Math.abs(rounded - pt.openingBalance) > 0.001) {
      await onUpdateOpeningBalance(pt.id, rounded);
      onNotify(`Opening balance updated for ${pt.name}.`);
    }
    setOpeningDrafts((prev) => {
      const copy = {...prev};
      delete copy[pt.id];
      return copy;
    });
  };

  const handleAddPt = async (e: React.FormEvent) => {
    e.preventDefault();
    setPtError('');
    const trimmed = newPtName.trim();
    if (!trimmed) {
      setPtError('Enter a payment type name.');
      return;
    }
    if (activePaymentTypes.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setPtError('That payment type already exists.');
      return;
    }
    await onAddPaymentType(trimmed);
    setNewPtName('');
    onNotify(`Added "${trimmed}".`);
  };

  const handleCommitRenamePt = async () => {
    if (!editingPtId) return;
    setPtError('');
    const trimmed = editingPtName.trim();
    if (!trimmed) {
      setPtError('Name cannot be empty.');
      return;
    }
    if (
      activePaymentTypes.some(
        (p) => p.id !== editingPtId && p.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setPtError('Another payment type already uses this name.');
      return;
    }
    await onRenamePaymentType(editingPtId, trimmed);
    setEditingPtId(null);
    setEditingPtName('');
    onNotify('Payment type renamed.');
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setCatError('Enter a category name.');
      return;
    }
    if (activeCategories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setCatError('That category already exists.');
      return;
    }
    await onAddCategory(trimmed);
    setNewCatName('');
    onNotify(`Added "${trimmed}".`);
  };

  const handleCommitRenameCat = async () => {
    if (!editingCatId) return;
    setCatError('');
    const trimmed = editingCatName.trim();
    if (!trimmed) {
      setCatError('Name cannot be empty.');
      return;
    }
    if (
      activeCategories.some(
        (c) => c.id !== editingCatId && c.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCatError('Another category already uses this name.');
      return;
    }
    await onRenameCategory(editingCatId, trimmed);
    setEditingCatId(null);
    setEditingCatName('');
    onNotify('Category renamed.');
  };

  const handleExportPDF = () => {
    exportToPDF({
      payments,
      paymentTypes,
      categories,
      range: selectedRange,
      totalBalance,
    });
    onNotify('PDF exported.');
  };

  const handleExportExcelRange = () => {
    exportToExcel({
      payments,
      paymentTypes,
      categories,
      events,
      settings,
      range: selectedRange,
      fullBackup: exportScope === 'all',
    });
    onNotify(exportScope === 'all' ? 'Full Excel backup downloaded.' : 'Excel export downloaded.');
  };

  const handleExportFullBackup = () => {
    exportToExcel({
      payments,
      paymentTypes,
      categories,
      events,
      settings,
      range: null,
      fullBackup: true,
    });
    onNotify('Full Excel backup downloaded.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImportSummary(null);
    setImporting(true);
    try {
      const res = await onImportBackup(file);
      const parts = [
        `${res.paymentsAdded} payments added`,
        `${res.paymentsSkipped} duplicates skipped`,
      ];
      if (res.paymentTypesAdded > 0) parts.push(`${res.paymentTypesAdded} payment types added`);
      if (res.categoriesAdded > 0) parts.push(`${res.categoriesAdded} categories added`);
      if (res.eventsAdded > 0) parts.push(`${res.eventsAdded} events added`);
      if (res.eventsSkipped > 0) parts.push(`${res.eventsSkipped} duplicate events skipped`);
      setImportSummary(`Restore complete: ${parts.join(', ')}.`);
      onNotify('Backup restored successfully.');
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Could not read this Excel file. Please select a valid Daily Expense backup.'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="pt-1">
        <h1 className="text-[24px] font-extrabold tracking-tight text-[#17241F] leading-tight">
          Settings
        </h1>
        <p className="text-[13px] font-medium text-[#56635D] mt-0.5">
          All data is stored offline on this device.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          {/* Hijri Moon Sighting Adjustment */}
          <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90 space-y-3">
            <div>
              <h2 className="text-[16px] font-bold text-[#17241F]">Hijri date adjustment</h2>
              <p className="text-[13px] text-[#56635D] mt-0.5">
                Adjust Umm al-Qura date for Pakistan moon sighting.
              </p>
            </div>

            <div className="grid grid-cols-5 gap-1.5 p-1 bg-[#F6F5EF] rounded-[14px]">
              {OFFSETS.map((val) => {
                const active = settings.hijriOffset === val;
                const label = val > 0 ? `+${val}` : String(val);
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateHijriOffset(val)}
                    className={`min-h-[44px] rounded-[10px] text-[14px] font-bold tabular-nums transition-all ${
                      active
                        ? 'bg-[#0F5C45] text-white shadow-sm'
                        : 'text-[#56635D] hover:text-[#17241F]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <p className="text-[13.5px] text-[#17241F] pt-1">
              Today&apos;s Hijri date:{' '}
              <span className="font-bold text-[#0F5C45]">{hijriPreview.formatted}</span>
            </p>
          </section>

          {/* Payment Types & Opening Balances */}
          <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90 space-y-4">
            <div>
              <h2 className="text-[16px] font-bold text-[#17241F]">
                Payment types &amp; opening balances
              </h2>
              <p className="text-[13px] text-[#56635D] mt-0.5">
                Set the starting balance for each account. Removing a type keeps all old payments and your total balance unchanged.
              </p>
            </div>

            <div className="divide-y divide-[#E6E3D8]/70">
              {activePaymentTypes.map((pt) => {
                const isEditing = editingPtId === pt.id;
                const draftVal =
                  openingDrafts[pt.id] !== undefined
                    ? openingDrafts[pt.id]
                    : String(pt.openingBalance);

                return (
                  <div key={pt.id} className="py-3 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={32}
                            autoFocus
                            value={editingPtName}
                            onChange={(e) => setEditingPtName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCommitRenamePt();
                              } else if (e.key === 'Escape') {
                                setEditingPtId(null);
                                setPtError('');
                              }
                            }}
                            className="flex-1 min-w-0 min-h-[40px] px-3 rounded-[10px] bg-[#F6F5EF] border border-[#0F5C45] text-[14px] font-semibold text-[#17241F] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleCommitRenamePt}
                            aria-label="Save name"
                            className="min-w-[40px] min-h-[40px] rounded-[10px] bg-[#0F5C45] text-white flex items-center justify-center"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPtId(null);
                              setPtError('');
                            }}
                            aria-label="Cancel rename"
                            className="min-w-[40px] min-h-[40px] rounded-[10px] bg-[#F6F5EF] text-[#56635D] flex items-center justify-center"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-[15px] font-semibold text-[#17241F] truncate">
                            {pt.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPtId(pt.id);
                                setEditingPtName(pt.name);
                                setPtError('');
                              }}
                              aria-label={`Rename ${pt.name}`}
                              className="min-w-[38px] min-h-[38px] rounded-[10px] flex items-center justify-center text-[#56635D] hover:bg-[#F6F5EF] hover:text-[#17241F] transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (activePaymentTypes.length <= 1) {
                                  setPtError('Keep at least one active payment type.');
                                  return;
                                }
                                setPtToRemove(pt);
                              }}
                              aria-label={`Remove ${pt.name}`}
                              className="min-w-[38px] min-h-[38px] rounded-[10px] flex items-center justify-center text-[#B3362B] hover:bg-[#B3362B]/10 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor={`ob-${pt.id}`}
                        className="text-[12.5px] font-medium text-[#56635D] shrink-0"
                      >
                        Opening balance
                      </label>
                      <div className="relative flex items-center w-40 sm:w-44">
                        <span className="absolute left-3 text-[12.5px] font-bold text-[#56635D] pointer-events-none">
                          Rs
                        </span>
                        <input
                          id={`ob-${pt.id}`}
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={draftVal}
                          onChange={(e) =>
                            setOpeningDrafts((prev) => ({...prev, [pt.id]: e.target.value}))
                          }
                          onBlur={() => handleSaveOpening(pt)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          className="w-full min-h-[40px] pl-9 pr-3 rounded-[10px] bg-[#F6F5EF] border border-[#E6E3D8] text-right text-[14px] font-bold text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddPt} className="flex items-center gap-2 pt-2">
              <input
                type="text"
                maxLength={32}
                placeholder="New payment type (e.g. SadaPay)"
                value={newPtName}
                onChange={(e) => setNewPtName(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] text-[#17241F] placeholder:text-[#56635D]/70 focus:outline-none focus:border-[#0F5C45] focus:bg-white"
              />
              <button
                type="submit"
                className="shrink-0 min-h-[44px] px-4 rounded-[12px] bg-[#0F5C45] text-white text-[13.5px] font-semibold flex items-center gap-1 hover:bg-[#0B4634] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>

            {ptError && <p className="text-[13px] font-medium text-[#B3362B]">{ptError}</p>}
          </section>
        </div>

        <div className="space-y-5">
          {/* Categories */}
          <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90 space-y-4">
            <div>
              <h2 className="text-[16px] font-bold text-[#17241F]">Categories</h2>
              <p className="text-[13px] text-[#56635D] mt-0.5">
                Removing a category does not delete any older payments.
              </p>
            </div>

            <div className="divide-y divide-[#E6E3D8]/70">
              {activeCategories.map((cat) => {
                const isEditing = editingCatId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 min-h-[46px]"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={32}
                          autoFocus
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitRenameCat();
                            } else if (e.key === 'Escape') {
                              setEditingCatId(null);
                              setCatError('');
                            }
                          }}
                          className="flex-1 min-w-0 min-h-[40px] px-3 rounded-[10px] bg-[#F6F5EF] border border-[#0F5C45] text-[14px] font-semibold text-[#17241F] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleCommitRenameCat}
                          aria-label="Save category name"
                          className="min-w-[40px] min-h-[40px] rounded-[10px] bg-[#0F5C45] text-white flex items-center justify-center"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(null);
                            setCatError('');
                          }}
                          aria-label="Cancel rename"
                          className="min-w-[40px] min-h-[40px] rounded-[10px] bg-[#F6F5EF] text-[#56635D] flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-[14.5px] font-semibold text-[#17241F] truncate">
                          {cat.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditingCatName(cat.name);
                              setCatError('');
                            }}
                            aria-label={`Rename ${cat.name}`}
                            className="min-w-[38px] min-h-[38px] rounded-[10px] flex items-center justify-center text-[#56635D] hover:bg-[#F6F5EF] hover:text-[#17241F] transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatToRemove(cat)}
                            aria-label={`Remove ${cat.name}`}
                            className="min-w-[38px] min-h-[38px] rounded-[10px] flex items-center justify-center text-[#B3362B] hover:bg-[#B3362B]/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddCat} className="flex items-center gap-2 pt-2">
              <input
                type="text"
                maxLength={32}
                placeholder="New category (e.g. Charity)"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] text-[#17241F] placeholder:text-[#56635D]/70 focus:outline-none focus:border-[#0F5C45] focus:bg-white"
              />
              <button
                type="submit"
                className="shrink-0 min-h-[44px] px-4 rounded-[12px] bg-[#0F5C45] text-white text-[13.5px] font-semibold flex items-center gap-1 hover:bg-[#0B4634] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>

            {catError && <p className="text-[13px] font-medium text-[#B3362B]">{catError}</p>}
          </section>

          {/* Backup & Export */}
          <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90 space-y-4">
            <div>
              <h2 className="text-[16px] font-bold text-[#17241F]">Backup and export</h2>
              <p className="text-[13px] text-[#56635D] mt-0.5">
                Export reports as PDF or Excel (.xlsx), or save and restore a full backup without duplicates.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F6F5EF] rounded-[12px]">
              <button
                type="button"
                onClick={() => setExportScope('all')}
                className={`min-h-[40px] rounded-[9px] text-[13px] font-semibold transition-all ${
                  exportScope === 'all' ? 'bg-white text-[#17241F] shadow-sm' : 'text-[#56635D]'
                }`}
              >
                All data
              </button>
              <button
                type="button"
                onClick={() => setExportScope('range')}
                className={`min-h-[40px] rounded-[9px] text-[13px] font-semibold transition-all ${
                  exportScope === 'range' ? 'bg-white text-[#17241F] shadow-sm' : 'text-[#56635D]'
                }`}
              >
                Date range
              </button>
            </div>

            {exportScope === 'range' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="exp-start" className="block text-[11.5px] font-semibold text-[#56635D] mb-1">
                    From
                  </label>
                  <input
                    id="exp-start"
                    type="date"
                    value={exportStart}
                    onChange={(e) => setExportStart(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 rounded-[10px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13px] font-medium tabular-nums focus:outline-none focus:border-[#0F5C45]"
                  />
                </div>
                <div>
                  <label htmlFor="exp-end" className="block text-[11.5px] font-semibold text-[#56635D] mb-1">
                    To
                  </label>
                  <input
                    id="exp-end"
                    type="date"
                    value={exportEnd}
                    onChange={(e) => setExportEnd(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 rounded-[10px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13px] font-medium tabular-nums focus:outline-none focus:border-[#0F5C45]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportPDF}
                className="min-h-[46px] rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-semibold text-[#17241F] flex items-center justify-center gap-1.5 hover:bg-[#ECE9DF] transition-colors"
              >
                <Download className="w-4 h-4 text-[#0F5C45]" />
                Export PDF
              </button>
              <button
                type="button"
                onClick={handleExportExcelRange}
                className="min-h-[46px] rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-semibold text-[#17241F] flex items-center justify-center gap-1.5 hover:bg-[#ECE9DF] transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12704A]" />
                Export Excel
              </button>
            </div>

            <div className="pt-3 border-t border-[#E6E3D8]/70 space-y-2.5">
              <button
                type="button"
                onClick={handleExportFullBackup}
                className="w-full min-h-[48px] rounded-[14px] bg-[#0F5C45] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#0B4634] transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Download full Excel backup
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[48px] rounded-[14px] bg-white border border-[#0F5C45] text-[#0F5C45] text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#0F5C45]/5 transition-colors disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {importing ? 'Restoring backup...' : 'Restore from Excel backup'}
              </button>

              {importSummary && (
                <p className="text-[13px] font-medium text-[#12704A]">{importSummary}</p>
              )}
              {importError && (
                <p className="text-[13px] font-medium text-[#B3362B]">{importError}</p>
              )}
            </div>
          </section>

          {/* App & Hadith */}
          <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90 space-y-3">
            <h2 className="text-[16px] font-bold text-[#17241F]">App</h2>
            <PWAInstallButton />
            <button
              type="button"
              onClick={onOpenHadith}
              className="w-full min-h-[48px] rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[#17241F] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#ECE9DF] transition-colors"
            >
              <BookOpen className="w-4 h-4 text-[#0F5C45]" />
              View today&apos;s Hadith
            </button>
          </section>
        </div>
      </div>

      {/* Confirm remove payment type */}
      <ConfirmDialog
        open={Boolean(ptToRemove)}
        title={`Remove "${ptToRemove?.name ?? ''}"?`}
        message="It will no longer appear in the list for new entries, but all older payments and your total balance will remain unchanged."
        confirmLabel="Remove"
        cancelLabel="Cancel"
        destructive
        onConfirm={async () => {
          if (ptToRemove) {
            await onRemovePaymentType(ptToRemove.id);
            onNotify(`Removed "${ptToRemove.name}".`);
            setPtToRemove(null);
          }
        }}
        onCancel={() => setPtToRemove(null)}
      />

      {/* Confirm remove category */}
      <ConfirmDialog
        open={Boolean(catToRemove)}
        title={`Remove "${catToRemove?.name ?? ''}"?`}
        message="Older payments using this category will stay intact with their original label."
        confirmLabel="Remove"
        cancelLabel="Cancel"
        destructive
        onConfirm={async () => {
          if (catToRemove) {
            await onRemoveCategory(catToRemove.id);
            onNotify(`Removed "${catToRemove.name}".`);
            setCatToRemove(null);
          }
        }}
        onCancel={() => setCatToRemove(null)}
      />
    </div>
  );
};
