import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {createId} from '../db/indexedDb';
import type {
  AppSettings,
  CalendarEvent,
  Category,
  DateRange,
  ImportResult,
  Payment,
  PaymentType,
} from '../types/expense';
import {formatPKR, roundMoney} from './currency';
import {
  formatEnglishDate,
  formatTime12,
  getKarachiToday,
  karachiDateTimeToTimestamp,
} from './dates';

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Handles YYYY-MM-DD strings, Excel serial numbers, and Date objects */
function normalizeExcelDate(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${pad2(raw.getMonth() + 1)}-${pad2(raw.getDate())}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) return `${isoMatch[1]}-${pad2(Number(isoMatch[2]))}-${pad2(Number(isoMatch[3]))}`;
  const dmyMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) return `${dmyMatch[3]}-${pad2(Number(dmyMatch[2]))}-${pad2(Number(dmyMatch[1]))}`;
  return '';
}

/** Handles HH:mm strings and Excel fractional day time numbers */
function normalizeExcelTime(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${pad2(raw.getHours())}:${pad2(raw.getMinutes())}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    const totalMinutes = Math.round((raw % 1) * 24 * 60);
    const h = Math.floor(totalMinutes / 60) % 24;
    const m = totalMinutes % 60;
    return `${pad2(h)}:${pad2(m)}`;
  }
  const s = String(raw ?? '').trim();
  const match24 = s.match(/^(\d{1,2}):(\d{2})/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return `${pad2(h)}:${pad2(m)}`;
  }
  return '12:00';
}

function parseExcelNumber(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  return Number(String(raw ?? '').replace(/,/g, '').trim());
}

function getPaymentFingerprint(p: {
  date: string;
  time: string;
  type: string;
  amount: number;
  paymentTypeName: string;
  categoryName: string;
  note: string;
}): string {
  return [
    p.date,
    p.time,
    p.type,
    roundMoney(p.amount).toFixed(2),
    normalizeName(p.paymentTypeName),
    normalizeName(p.categoryName),
    normalizeName(p.note),
  ].join('|');
}

function filterPaymentsByRange(payments: Payment[], range: DateRange | null): Payment[] {
  if (!range) return payments;
  return payments.filter((p) => p.date >= range.start && p.date <= range.end);
}

function resolveNames(
  p: Payment,
  paymentTypeMap: Map<string, PaymentType>,
  categoryMap: Map<string, Category>
) {
  const ptName = paymentTypeMap.get(p.paymentTypeId)?.name ?? p.paymentTypeName;
  const catName = p.categoryId ? categoryMap.get(p.categoryId)?.name ?? p.categoryName : p.categoryName;
  return {ptName, catName: catName || 'Other'};
}

/** Exports summary + payment table to PDF */
export function exportToPDF(params: {
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  range: DateRange | null;
  totalBalance: number;
}) {
  const {paymentTypes, categories, range, totalBalance} = params;
  const filtered = filterPaymentsByRange(params.payments, range).sort(
    (a, b) => b.timestamp - a.timestamp
  );
  const ptMap = new Map(paymentTypes.map((p) => [p.id, p]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totalIn = roundMoney(
    filtered.filter((p) => p.type === 'in').reduce((s, p) => s + p.amount, 0)
  );
  const totalOut = roundMoney(
    filtered.filter((p) => p.type === 'out').reduce((s, p) => s + p.amount, 0)
  );
  const net = roundMoney(totalIn - totalOut);

  const doc = new jsPDF({orientation: 'portrait', unit: 'pt', format: 'a4'});
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 92, 69); // #0F5C45
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('Daily Expense', 40, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const periodLabel = range
    ? range.start === range.end
      ? formatEnglishDate(range.start)
      : `${formatEnglishDate(range.start)} to ${formatEnglishDate(range.end)}`
    : 'All recorded payments';
  doc.text(`Period: ${periodLabel}  |  Generated: ${formatEnglishDate(getKarachiToday())}`, 40, 62);

  // Summary boxes
  const boxY = 108;
  const boxGap = 12;
  const boxW = (pageWidth - 80 - boxGap * 3) / 4;
  const summaryItems = [
    {label: 'Total In', value: formatPKR(totalIn), color: [18, 112, 74] as const},
    {label: 'Total Out', value: formatPKR(totalOut), color: [179, 54, 43] as const},
    {label: 'Net Change', value: formatPKR(net, {showSign: true}), color: [23, 36, 31] as const},
    {label: 'Current Balance', value: formatPKR(totalBalance), color: [15, 92, 69] as const},
  ];

  summaryItems.forEach((item, idx) => {
    const x = 40 + idx * (boxW + boxGap);
    doc.setFillColor(246, 245, 239);
    doc.roundedRect(x, boxY, boxW, 54, 8, 8, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(86, 99, 93);
    doc.text(item.label, x + 10, boxY + 18);
    doc.setFont('helvetica', 'bold');
    const fontSize = item.value.length > 15 ? 8.5 : item.value.length > 12 ? 9.8 : 11;
    doc.setFontSize(fontSize);
    doc.setTextColor(item.color[0], item.color[1], item.color[2]);
    doc.text(item.value, x + 10, boxY + 39);
  });

  // Table
  const rows = filtered.map((p) => {
    const {ptName, catName} = resolveNames(p, ptMap, catMap);
    return [
      p.date,
      formatTime12(p.time),
      catName,
      ptName,
      p.note || '-',
      p.type === 'in' ? 'In' : 'Out',
      `${p.type === 'in' ? '+' : '-'}${formatPKR(p.amount)}`,
    ];
  });

  autoTable(doc, {
    startY: 182,
    head: [['Date', 'Time', 'Category', 'Payment Type', 'Note', 'Type', 'Amount (PKR)']],
    body: rows.length > 0 ? rows : [['-', '-', 'No payments in selected period', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [15, 92, 69],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 8.5,
      textColor: [23, 36, 31],
      cellPadding: 6,
      lineColor: [230, 227, 216],
      lineWidth: 0.5,
    },
    alternateRowStyles: {
      fillColor: [250, 249, 245],
    },
    columnStyles: {
      0: {cellWidth: 64},
      1: {cellWidth: 52},
      5: {cellWidth: 34},
      6: {cellWidth: 78, halign: 'right'},
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 6 && rows.length > 0) {
        const val = String(data.cell.raw ?? '');
        if (val.startsWith('+')) data.cell.styles.textColor = [18, 112, 74];
        else if (val.startsWith('-')) data.cell.styles.textColor = [179, 54, 43];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const fileSuffix = range ? `${range.start}_to_${range.end}` : 'all';
  doc.save(`daily-expense-${fileSuffix}.pdf`);
}

/**
 * Exports Excel (.xlsx) workbook.
 * When fullBackup is true (or range is null), includes complete Payments,
 * PaymentTypes (with opening balances & archived flag), Categories, and Settings
 * sheets so the file can restore everything cleanly without duplicates.
 */
export function exportToExcel(params: {
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  events?: CalendarEvent[];
  settings: AppSettings;
  range: DateRange | null;
  fullBackup: boolean;
}) {
  const {paymentTypes, categories, settings, range, fullBackup} = params;
  const eventsList = params.events ?? [];
  const filtered = fullBackup
    ? [...params.payments].sort((a, b) => b.timestamp - a.timestamp)
    : filterPaymentsByRange(params.payments, range).sort((a, b) => b.timestamp - a.timestamp);

  const ptMap = new Map(paymentTypes.map((p) => [p.id, p]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totalIn = roundMoney(
    filtered.filter((p) => p.type === 'in').reduce((s, p) => s + p.amount, 0)
  );
  const totalOut = roundMoney(
    filtered.filter((p) => p.type === 'out').reduce((s, p) => s + p.amount, 0)
  );

  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows = [
    {Metric: 'Export Type', Value: fullBackup ? 'Full Backup' : 'Date Range Export'},
    {Metric: 'Period', Value: fullBackup || !range ? 'All Data' : `${range.start} to ${range.end}`},
    {Metric: 'Generated Date', Value: getKarachiToday()},
    {Metric: 'Total Payments', Value: filtered.length},
    {Metric: 'Total In (PKR)', Value: totalIn},
    {Metric: 'Total Out (PKR)', Value: totalOut},
    {Metric: 'Net Flow (PKR)', Value: roundMoney(totalIn - totalOut)},
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Payments
  const paymentRows = filtered.map((p) => {
    const {ptName, catName} = resolveNames(p, ptMap, catMap);
    return {
      ID: p.id,
      Date: p.date,
      Time: p.time,
      Type: p.type,
      Amount: roundMoney(p.amount),
      PaymentTypeID: p.paymentTypeId,
      PaymentType: ptName,
      CategoryID: p.categoryId ?? '',
      Category: catName,
      Note: p.note,
      Timestamp: p.timestamp,
      CreatedAt: p.createdAt,
      UpdatedAt: p.updatedAt,
    };
  });
  const wsPayments = XLSX.utils.json_to_sheet(
    paymentRows.length > 0
      ? paymentRows
      : [
          {
            ID: '',
            Date: '',
            Time: '',
            Type: '',
            Amount: '',
            PaymentTypeID: '',
            PaymentType: '',
            CategoryID: '',
            Category: '',
            Note: '',
            Timestamp: '',
            CreatedAt: '',
            UpdatedAt: '',
          },
        ]
  );
  XLSX.utils.book_append_sheet(wb, wsPayments, 'Payments');

  // Sheet 3: PaymentTypes (included in full backup & range export for clarity)
  const ptRows = paymentTypes.map((pt) => ({
    ID: pt.id,
    Name: pt.name,
    OpeningBalance: roundMoney(pt.openingBalance),
    Order: pt.order,
    Archived: pt.archived ? 'true' : 'false',
    IsDefault: pt.isDefault ? 'true' : 'false',
    CreatedAt: pt.createdAt,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ptRows), 'PaymentTypes');

  // Sheet 4: Categories
  const catRows = categories.map((cat) => ({
    ID: cat.id,
    Name: cat.name,
    Order: cat.order,
    Archived: cat.archived ? 'true' : 'false',
    IsDefault: cat.isDefault ? 'true' : 'false',
    CreatedAt: cat.createdAt,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(catRows), 'Categories');

  // Sheet 5: Settings
  const settingsRows = [{Key: 'hijriOffset', Value: String(settings.hijriOffset)}];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(settingsRows), 'Settings');

  // Sheet 6: CalendarEvents
  const filteredEvents = fullBackup
    ? eventsList
    : range
      ? eventsList.filter((e) => e.date >= range.start && e.date <= range.end)
      : eventsList;
  if (filteredEvents.length > 0 || fullBackup) {
    const evtRows =
      filteredEvents.length > 0
        ? filteredEvents.map((e) => ({
            ID: e.id,
            Date: e.date,
            Time: e.time,
            Title: e.title,
            Note: e.note,
            CreatedAt: e.createdAt,
            UpdatedAt: e.updatedAt,
          }))
        : [{ID: '', Date: '', Time: '', Title: '', Note: '', CreatedAt: '', UpdatedAt: ''}];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(evtRows), 'CalendarEvents');
  }

  const suffix = fullBackup
    ? `backup-${getKarachiToday()}`
    : range
      ? `${range.start}_to_${range.end}`
      : 'all';
  XLSX.writeFile(wb, `daily-expense-${suffix}.xlsx`);
}

function parseBool(v: unknown): boolean {
  return String(v ?? '').toLowerCase() === 'true' || v === true || v === 1;
}

/**
 * Parses an uploaded .xlsx backup workbook and merges it into current records
 * without creating duplicates.
 */
export async function parseExcelBackup(
  file: File,
  existing: {
    payments: Payment[];
    paymentTypes: PaymentType[];
    categories: Category[];
    events?: CalendarEvent[];
  }
): Promise<{
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  events: CalendarEvent[];
  settings: Partial<AppSettings>;
  result: ImportResult;
}> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, {type: 'array'});

  const now = Date.now();
  const result: ImportResult = {
    paymentsAdded: 0,
    paymentsSkipped: 0,
    paymentTypesAdded: 0,
    paymentTypesUpdated: 0,
    categoriesAdded: 0,
    categoriesUpdated: 0,
    eventsAdded: 0,
    eventsSkipped: 0,
  };

  // Clone maps for merge (prefer active entries when indexing by normalized name)
  const mergedPTMap = new Map<string, PaymentType>(existing.paymentTypes.map((p) => [p.id, {...p}]));
  const ptByName = new Map<string, PaymentType>();
  for (const p of mergedPTMap.values()) {
    const key = normalizeName(p.name);
    if (!ptByName.has(key) || !p.archived) ptByName.set(key, p);
  }
  const ptIdRemap = new Map<string, string>();

  const mergedCatMap = new Map<string, Category>(existing.categories.map((c) => [c.id, {...c}]));
  const catByName = new Map<string, Category>();
  for (const c of mergedCatMap.values()) {
    const key = normalizeName(c.name);
    if (!catByName.has(key) || !c.archived) catByName.set(key, c);
  }
  const catIdRemap = new Map<string, string>();

  // 1. Import PaymentTypes
  const ptSheet = wb.Sheets['PaymentTypes'];
  if (ptSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ptSheet);
    for (const row of rows) {
      const name = String(row.Name ?? '').trim();
      if (!name) continue;
      const incomingId = String(row.ID ?? '').trim() || createId('pt');
      const openingBalance = parseExcelNumber(row.OpeningBalance);
      const safeOpening = Number.isFinite(openingBalance) ? roundMoney(openingBalance) : 0;
      const orderNum = Number(row.Order);
      const archived = parseBool(row.Archived);
      const isDefault = parseBool(row.IsDefault);
      const createdAt = Number(row.CreatedAt) || now;

      const byId = mergedPTMap.get(incomingId);
      const byNormName = ptByName.get(normalizeName(name));
      const match = byId ?? byNormName;

      if (match) {
        ptIdRemap.set(incomingId, match.id);
        let changed = false;
        if (Math.abs(match.openingBalance - safeOpening) > 0.001) {
          match.openingBalance = safeOpening;
          changed = true;
        }
        if (match.name !== name && byId) {
          match.name = name;
          changed = true;
        }
        if (changed) result.paymentTypesUpdated += 1;
      } else {
        const created: PaymentType = {
          id: incomingId,
          name,
          openingBalance: safeOpening,
          order: Number.isFinite(orderNum) ? orderNum : mergedPTMap.size,
          isDefault,
          archived,
          createdAt,
        };
        mergedPTMap.set(created.id, created);
        ptByName.set(normalizeName(name), created);
        ptIdRemap.set(incomingId, created.id);
        result.paymentTypesAdded += 1;
      }
    }
  }

  // 2. Import Categories
  const catSheet = wb.Sheets['Categories'];
  if (catSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(catSheet);
    for (const row of rows) {
      const name = String(row.Name ?? '').trim();
      if (!name) continue;
      const incomingId = String(row.ID ?? '').trim() || createId('cat');
      const orderNum = Number(row.Order);
      const archived = parseBool(row.Archived);
      const isDefault = parseBool(row.IsDefault);
      const createdAt = Number(row.CreatedAt) || now;

      const byId = mergedCatMap.get(incomingId);
      const byNormName = catByName.get(normalizeName(name));
      const match = byId ?? byNormName;

      if (match) {
        catIdRemap.set(incomingId, match.id);
        if (match.name !== name && byId) {
          match.name = name;
          result.categoriesUpdated += 1;
        }
      } else {
        const created: Category = {
          id: incomingId,
          name,
          order: Number.isFinite(orderNum) ? orderNum : mergedCatMap.size,
          isDefault,
          archived,
          createdAt,
        };
        mergedCatMap.set(created.id, created);
        catByName.set(normalizeName(name), created);
        catIdRemap.set(incomingId, created.id);
        result.categoriesAdded += 1;
      }
    }
  }

  // 3. Import Payments (deduplicate by ID AND content fingerprint)
  const existingIds = new Set(existing.payments.map((p) => p.id));
  const existingFingerprints = new Set(
    existing.payments.map((p) => {
      const ptName = mergedPTMap.get(p.paymentTypeId)?.name ?? p.paymentTypeName;
      const catName = p.categoryId ? mergedCatMap.get(p.categoryId)?.name ?? p.categoryName : p.categoryName;
      return getPaymentFingerprint({
        date: p.date,
        time: p.time,
        type: p.type,
        amount: p.amount,
        paymentTypeName: ptName,
        categoryName: catName,
        note: p.note,
      });
    })
  );

  const newPayments: Payment[] = [];
  const paySheet = wb.Sheets['Payments'];
  if (!paySheet) {
    throw new Error('Could not find a "Payments" sheet in this Excel file.');
  }
  const payRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(paySheet);

  for (const row of payRows) {
    const rawAmount = parseExcelNumber(row.Amount);
    const date = normalizeExcelDate(row.Date);
    const rawType = String(row.Type ?? '').trim().toLowerCase();
    if (!date || !Number.isFinite(rawAmount) || rawAmount <= 0 || (rawType !== 'in' && rawType !== 'out')) {
      continue;
    }
    const amount = roundMoney(rawAmount);
    const time = normalizeExcelTime(row.Time);
    const note = String(row.Note ?? '').trim();
    const incomingId = String(row.ID ?? '').trim();
    const incomingPtId = String(row.PaymentTypeID ?? '').trim();
    const incomingPtName = String(row.PaymentType ?? '').trim() || 'Cash';
    const incomingCatId = String(row.CategoryID ?? '').trim();
    const incomingCatName = String(row.Category ?? '').trim() || 'Other';

    // Resolve payment type ID (preserve link if exists, else create archived/active entry? add active if brand new)
    let resolvedPtId = ptIdRemap.get(incomingPtId) ?? (mergedPTMap.has(incomingPtId) ? incomingPtId : '');
    if (!resolvedPtId) {
      const byName = ptByName.get(normalizeName(incomingPtName));
      if (byName) {
        resolvedPtId = byName.id;
      } else {
        const createdPt: PaymentType = {
          id: incomingPtId || createId('pt'),
          name: incomingPtName,
          openingBalance: 0,
          order: mergedPTMap.size,
          archived: false,
          createdAt: now,
        };
        mergedPTMap.set(createdPt.id, createdPt);
        ptByName.set(normalizeName(incomingPtName), createdPt);
        resolvedPtId = createdPt.id;
        result.paymentTypesAdded += 1;
      }
    }

    // Resolve category ID
    let resolvedCatId: string | null =
      catIdRemap.get(incomingCatId) ?? (incomingCatId && mergedCatMap.has(incomingCatId) ? incomingCatId : null);
    if (!resolvedCatId && incomingCatName) {
      const byName = catByName.get(normalizeName(incomingCatName));
      if (byName) {
        resolvedCatId = byName.id;
      } else {
        const createdCat: Category = {
          id: incomingCatId || createId('cat'),
          name: incomingCatName,
          order: mergedCatMap.size,
          archived: false,
          createdAt: now,
        };
        mergedCatMap.set(createdCat.id, createdCat);
        catByName.set(normalizeName(incomingCatName), createdCat);
        resolvedCatId = createdCat.id;
        result.categoriesAdded += 1;
      }
    }

    const ptNameResolved = mergedPTMap.get(resolvedPtId)?.name ?? incomingPtName;
    const catNameResolved = resolvedCatId ? mergedCatMap.get(resolvedCatId)?.name ?? incomingCatName : incomingCatName;

    const fp = getPaymentFingerprint({
      date,
      time,
      type: rawType,
      amount,
      paymentTypeName: ptNameResolved,
      categoryName: catNameResolved,
      note,
    });

    if ((incomingId && existingIds.has(incomingId)) || existingFingerprints.has(fp)) {
      result.paymentsSkipped += 1;
      continue;
    }

    const finalId = incomingId || createId('pay');
    const ts = Number(row.Timestamp) || karachiDateTimeToTimestamp(date, time);
    const createdAt = Number(row.CreatedAt) || now;
    const updatedAt = Number(row.UpdatedAt) || createdAt;

    const payment: Payment = {
      id: finalId,
      type: rawType,
      amount,
      paymentTypeId: resolvedPtId,
      paymentTypeName: ptNameResolved,
      categoryId: resolvedCatId,
      categoryName: catNameResolved,
      note,
      date,
      time,
      timestamp: ts,
      createdAt,
      updatedAt,
    };
    newPayments.push(payment);
    existingIds.add(finalId);
    existingFingerprints.add(fp);
    result.paymentsAdded += 1;
  }

  // 4. Settings
  const settings: Partial<AppSettings> = {};
  const settingsSheet = wb.Sheets['Settings'];
  if (settingsSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(settingsSheet);
    for (const row of rows) {
      if (String(row.Key ?? '') === 'hijriOffset') {
        const val = Number(row.Value);
        if (val === -2 || val === -1 || val === 0 || val === 1 || val === 2) {
          settings.hijriOffset = val;
        }
      }
    }
  }

  // 5. CalendarEvents (optional sheet for backward compatibility)
  const existingEvents = existing.events ?? [];
  const existingEvtIds = new Set(existingEvents.map((e) => e.id));
  const existingEvtFps = new Set(
    existingEvents.map((e) =>
      [e.date, e.time, normalizeName(e.title), normalizeName(e.note)].join('|')
    )
  );
  const newEvents: CalendarEvent[] = [];
  const evtSheet = wb.Sheets['CalendarEvents'];
  if (evtSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(evtSheet);
    for (const row of rows) {
      const date = normalizeExcelDate(row.Date);
      const title = String(row.Title ?? '').trim();
      if (!date || !title) continue;
      const incomingId = String(row.ID ?? '').trim();
      const rawTime = String(row.Time ?? '').trim();
      const time = rawTime ? normalizeExcelTime(row.Time) : '';
      const note = String(row.Note ?? '').trim();
      const fp = [date, time, normalizeName(title), normalizeName(note)].join('|');
      if ((incomingId && existingEvtIds.has(incomingId)) || existingEvtFps.has(fp)) {
        result.eventsSkipped += 1;
        continue;
      }
      const id = incomingId || createId('evt');
      const createdAt = Number(row.CreatedAt) || now;
      const updatedAt = Number(row.UpdatedAt) || createdAt;
      newEvents.push({id, date, title, time, note, createdAt, updatedAt});
      existingEvtIds.add(id);
      existingEvtFps.add(fp);
      result.eventsAdded += 1;
    }
  }

  const allPayments = [...existing.payments, ...newPayments].sort(
    (a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt
  );
  const allPaymentTypes = [...mergedPTMap.values()].sort(
    (a, b) => a.order - b.order || a.createdAt - b.createdAt
  );
  const allCategories = [...mergedCatMap.values()].sort(
    (a, b) => a.order - b.order || a.createdAt - b.createdAt
  );
  const allEvents = [...existingEvents, ...newEvents].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1;
    if (b.time) return 1;
    return a.createdAt - b.createdAt;
  });

  return {
    payments: allPayments,
    paymentTypes: allPaymentTypes,
    categories: allCategories,
    events: allEvents,
    settings,
    result,
  };
}
