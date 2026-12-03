// ═══════════════════════════════════════════════════════
// FinMatrix — A document as receipt-printer lines
// ═══════════════════════════════════════════════════════
// An 80 mm or 58 mm receipt is fixed-width text, the way a receipt printer
// prints it: 42 or 32 characters to a line, columns lined up by character.
// receiptHtml.ts draws these lines in a monospace face on a page exactly as
// long as they are — expo-print cannot size a page to its content, so the
// height is counted from the lines.
//
// The web builds the same lines (FinMatrix-Web src/features/documents
// /receiptLines.ts), so a receipt reads the same whichever device printed it —
// change both together.

import type { Customer, Invoice } from '../types';
import type { CompanyInfo } from './invoicePdf';
import { formatCurrency, formatDate } from './formatters';

export interface ReceiptLine {
  /** Exactly the printed text, padded to the column count where it is aligned. */
  text: string;
  bold?: boolean;
}

/** What a receipt prints — the parts of a document that fit a roll. */
export interface ReceiptDocument {
  company: { name: string; lines: string[] };
  kind: string;
  number: string;
  /** "Paid", "Void", "Draft"… — printed as a line, since a faint stamp does not print on thermal paper. */
  stamp?: string | null;
  meta: { label: string; value: string }[];
  party?: { label: string; name: string; phone?: string } | null;
  showQuantity: boolean;
  showTax: boolean;
  lines: {
    description: string;
    quantity: number | null;
    unitPrice: number | null;
    taxRate: number;
    amount: number;
  }[];
  totals: { label: string; value: number; prefix?: string; bold?: boolean; dividerBefore?: boolean }[];
  notes: { title: string; text: string }[];
}

/** Split text into lines of at most `width` characters, at spaces where it can. */
export function wrapText(text: string, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      // A word longer than the line is cut, never allowed to overflow.
      for (let w = word; w.length > 0; ) {
        const room = line ? width - line.length - 1 : width;
        if (w.length <= room) {
          line = line ? `${line} ${w}` : w;
          w = '';
        } else if (!line) {
          out.push(w.slice(0, width));
          w = w.slice(width);
        } else {
          out.push(line);
          line = '';
        }
      }
    }
    if (line || out.length === 0) out.push(line);
  }
  return out;
}

/**
 * A letterhead line such as "phone · email": whole when it fits, else broken
 * at its " · " separators rather than mid-way, each part wrapped if it must be.
 */
export function fitParts(line: string, width: number): string[] {
  if (line.length <= width) return [line];
  const out: string[] = [];
  let current = '';
  for (const part of line.split(' · ')) {
    const joined = current ? `${current} · ${part}` : part;
    if (joined.length <= width) {
      current = joined;
    } else {
      if (current) out.push(current);
      const wrapped = wrapText(part, width);
      current = wrapped.pop() ?? '';
      out.push(...wrapped);
    }
  }
  if (current) out.push(current);
  return out;
}

const center = (text: string, width: number): string => {
  const pad = Math.max(0, Math.floor((width - text.length) / 2));
  return ' '.repeat(pad) + text;
};

/**
 * "Label ........ value" across the line: the label left, the value right. A
 * label too long to share the line wraps above, and the value takes the last
 * line it fits on.
 */
export function leftRight(label: string, value: string, width: number): string[] {
  const room = width - value.length - 1;
  // An indented label ("  2 x 125.00") keeps its indent on every line.
  const indent = /^ */.exec(label)?.[0] ?? '';
  const lines = wrapText(label.trimStart(), Math.max(room - indent.length, 1)).map(l => indent + l);
  const last = lines[lines.length - 1] ?? '';
  if (value.length === 0) return lines;
  if (room > 0 && last.length <= room) {
    lines[lines.length - 1] = last + ' '.repeat(width - last.length - value.length) + value;
    return lines;
  }
  return [...lines, ' '.repeat(Math.max(0, width - value.length)) + value];
}

const quantityText = (n: number): string => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
/** A figure in a column: no currency prefix — the totals carry it. */
const amountText = (n: number): string => formatCurrency(n, '');

/**
 * The receipt's lines for a document, `width` characters wide: the company,
 * the document and who it is for, each line with its quantity and price, the
 * totals, the notes, and a closing line.
 */
export function receiptLines(doc: ReceiptDocument, width: number, generatedAt?: string): ReceiptLine[] {
  const out: ReceiptLine[] = [];
  const push = (texts: string[], bold = false) =>
    texts.forEach(text => out.push(bold ? { text, bold } : { text }));
  const rule = (ch = '-') => out.push({ text: ch.repeat(width) });

  // ── The company ──
  push(wrapText(doc.company.name, width).map(l => center(l, width)), true);
  for (const line of doc.company.lines) push(fitParts(line, width).map(l => center(l, width)));
  rule();

  // ── The document ──
  push([center(doc.kind.toUpperCase(), width)], true);
  if (doc.number) push(wrapText(doc.number, width).map(l => center(l, width)));
  if (doc.stamp) push([center(`*** ${doc.stamp.toUpperCase()} ***`, width)], true);
  for (const m of doc.meta) {
    if (!m.value || m.value === doc.number) continue;
    push(leftRight(m.label, m.value, width));
  }
  if (doc.party) {
    push(wrapText(`${doc.party.label}: ${doc.party.name || '—'}`, width));
    if (doc.party.phone) push(wrapText(doc.party.phone, width));
  }
  rule();

  // ── The lines ──
  for (const line of doc.lines) {
    const amount = amountText(line.amount);
    if (doc.showQuantity && line.quantity !== null) {
      push(wrapText(line.description || '—', width));
      const rate = line.unitPrice === null ? '' : ` x ${amountText(line.unitPrice)}`;
      const tax = doc.showTax && line.taxRate ? ` +${line.taxRate}%` : '';
      push(leftRight(`  ${quantityText(line.quantity)}${rate}${tax}`, amount, width));
    } else {
      push(leftRight(line.description || '—', amount, width));
    }
  }
  rule();

  // ── The totals ──
  for (const t of doc.totals) {
    if (t.dividerBefore) rule();
    push(leftRight(t.label, `${t.prefix ?? ''}${formatCurrency(t.value)}`, width), !!t.bold);
  }

  // ── Notes and the close ──
  for (const n of doc.notes) {
    if (!n.text.trim()) continue;
    rule();
    push([n.title]);
    push(wrapText(n.text, width));
  }
  rule('=');
  push([center('Thank you', width)], true);
  if (generatedAt) push(wrapText(generatedAt, width).map(l => center(l, width)));
  return out;
}

// ─── Documents as receipts ──────────────────────────────

const joinDots = (...parts: Array<string | undefined | null>): string =>
  parts.filter((p): p is string => !!p && p.trim().length > 0).join(' · ');

/** The letterhead lines, as the web's companyForDocument writes them. */
export const companyReceiptLines = (company: CompanyInfo): string[] =>
  [
    company.addressLine1,
    company.addressLine2,
    joinDots(company.phone, company.email),
    joinDots(
      company.website,
      company.taxId ? `${company.taxIdLabel?.trim() || 'Tax ID'} ${company.taxId}` : '',
    ),
  ].filter((l): l is string => !!l && l.trim().length > 0);

const STAMP: Partial<Record<Invoice['status'], string>> = {
  draft: 'Draft',
  paid: 'Paid',
  void: 'Void',
  cancelled: 'Cancelled',
};

/** An invoice as a receipt — the same parts, labels and order as the web's. */
export function invoiceReceiptDocument(
  invoice: Invoice,
  customer: Customer | null | undefined,
  company: CompanyInfo,
): ReceiptDocument {
  const balance = invoice.total - invoice.amountPaid;
  return {
    company: { name: company.name, lines: companyReceiptLines(company) },
    kind: 'Invoice',
    number: invoice.invoiceNumber,
    stamp: STAMP[invoice.status] ?? null,
    meta: [
      { label: 'Issue date', value: invoice.issueDate ? formatDate(invoice.issueDate) : '' },
      { label: 'Due date', value: invoice.dueDate ? formatDate(invoice.dueDate) : '' },
    ],
    party: {
      label: 'Bill to',
      name: customer?.name || invoice.customerName,
      phone: customer?.phone || undefined,
    },
    showQuantity: true,
    showTax: true,
    lines: invoice.lines.map(l => ({
      description: l.description || l.itemName || '—',
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      taxRate: l.taxRate,
      amount: l.amount,
    })),
    totals: [
      { label: 'Subtotal', value: invoice.subtotal },
      ...(invoice.discountAmount > 0
        ? [
            {
              label: invoice.discountType === 'percent' ? `Discount (${invoice.discountValue}%)` : 'Discount',
              value: invoice.discountAmount,
              prefix: '− ',
            },
          ]
        : []),
      { label: 'Tax', value: invoice.taxAmount },
      { label: 'Total', value: invoice.total, bold: true, dividerBefore: true },
      { label: 'Amount paid', value: invoice.amountPaid },
      { label: 'Balance due', value: balance, bold: true },
    ],
    notes: [{ title: 'Notes', text: invoice.notes ?? '' }],
  };
}
