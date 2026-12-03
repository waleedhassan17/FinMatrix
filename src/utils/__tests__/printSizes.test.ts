// Paper sizes, receipts and half pages — the same rules as the web
// (FinMatrix-Web src/features/pdf/__tests__/printSizes.test.tsx).

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(), printAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: 'cache' } }));

import * as Print from 'expo-print';
import { File } from 'expo-file-system';

import {
  companySheet,
  defaultSheetFor,
  mapPrintPreferences,
  printSize,
  resolvePrintSetup,
  SALES_SIZES,
  setCompanySheet,
  SHEET_SIZES,
  type PrintSetup,
} from '../documentPaper';
import { fitParts, invoiceReceiptDocument, leftRight, receiptLines, wrapText } from '../receiptLines';
import { buildReceiptHtml, receiptFontSize } from '../receiptHtml';
import { halfOnSheetHtml, printSheetToFile, TOO_LONG_FOR_HALF } from '../sheetPrint';
import { buildInvoiceHtml, generateInvoicePdf } from '../invoicePdf';
import type { Invoice } from '../../types';

const company = {
  name: 'Al-Noor Traders',
  addressLine1: '14 Circular Road',
  addressLine2: 'Lahore, Pakistan',
  phone: '+92 42 3577 1234',
  email: 'sales@alnoor.pk',
  website: 'alnoor.pk',
  taxId: '1234567-8',
  taxIdLabel: 'NTN',
};

const invoice = (over: Partial<Invoice> = {}): Invoice =>
  ({
    id: 'i1',
    companyId: 'c1',
    invoiceNumber: 'INV-2026-0047',
    customerId: 'cu1',
    customerName: 'Faisal General Store',
    issueDate: '2026-12-03',
    dueDate: '2026-12-10',
    status: 'sent',
    lines: [
      {
        id: 'l1',
        itemId: '',
        itemName: 'Basmati Rice 5kg (Super Kernel)',
        description: 'Basmati Rice 5kg (Super Kernel)',
        quantity: 2,
        unitPrice: 2450,
        taxRate: 0,
        amount: 4900,
      },
    ],
    subtotal: 4900,
    taxAmount: 0,
    discountType: 'none',
    discountValue: 0,
    discountAmount: 0,
    total: 4900,
    amountPaid: 0,
    notes: '',
    createdBy: 'u1',
    createdAt: '',
    updatedAt: '',
    ...over,
  }) as unknown as Invoice;

const setup = (over: Partial<PrintSetup>): PrintSetup => ({ sheet: 'a4', size: 'full', halfPagePaper: 'shared', ...over });

describe('paper sizes', () => {
  it('lays pages out in whole points, as Android expo-print requires', () => {
    expect(printSize('a4')).toEqual({ width: 595, height: 842 });
    expect(printSize('a4', 'half')).toEqual({ width: 595, height: 421 });
    expect(printSize('letter')).toEqual({ width: 612, height: 792 });
    expect(printSize('letter', 'half')).toEqual({ width: 612, height: 396 });
    expect(printSize('a4', 'full', 'landscape')).toEqual({ width: 842, height: 595 });
  });

  it('uses Letter across the Americas listed and A4 elsewhere', () => {
    expect(defaultSheetFor('United States')).toBe('letter');
    expect(defaultSheetFor('CA')).toBe('letter');
    expect(defaultSheetFor('Pakistan')).toBe('a4');
    expect(defaultSheetFor(undefined)).toBe('a4');
  });

  it("prefers the phone's choice, then the company's sales size, then a full page — never one not offered", () => {
    const company = { salesSize: 'half' as const };
    expect(resolvePrintSetup({ allowed: SALES_SIZES, device: 'receipt58', company, salesDocument: true }).size).toBe(
      'receipt58',
    );
    expect(resolvePrintSetup({ allowed: SALES_SIZES, company, salesDocument: true }).size).toBe('half');
    expect(resolvePrintSetup({ allowed: SHEET_SIZES, device: 'receipt80' }).size).toBe('full');
    expect(resolvePrintSetup({ allowed: SHEET_SIZES, company }).size).toBe('full');
  });

  it('keeps only print preferences it knows', () => {
    expect(mapPrintPreferences({ sheet: 'letter', salesSize: 'huge' })).toEqual({ sheet: 'letter' });
  });

  it("follows the signed-in company's sheet", () => {
    setCompanySheet('letter');
    expect(companySheet()).toBe('letter');
    setCompanySheet(null);
    expect(companySheet()).toBe('a4');
  });
});

describe('receipt lines', () => {
  it('wraps, aligns and breaks letterhead lines as the web does', () => {
    expect(wrapText('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 10)).toEqual(['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ']);
    expect(leftRight('  2 x 2,450.00', '4,900.00', 32)[0]).toHaveLength(32);
    expect(leftRight('  2 x 2,450.00', '4,900.00', 32)[0].startsWith('  2 x')).toBe(true);
    expect(fitParts('+92 42 3577 1234 · sales@alnoor.pk', 32)).toEqual(['+92 42 3577 1234', 'sales@alnoor.pk']);
  });

  for (const width of [42, 32]) {
    it(`never prints a line wider than ${width} characters`, () => {
      const lines = receiptLines(invoiceReceiptDocument(invoice(), null, company), width, 'Dec 3, 2026 4:05 PM');
      expect(lines.every(l => l.text.length <= width)).toBe(true);
    });
  }

  it('prints the company with its tax label, the invoice, the line and the totals', () => {
    const text = receiptLines(invoiceReceiptDocument(invoice(), null, company), 42)
      .map(l => l.text)
      .join('\n');
    expect(text).toContain('NTN 1234567-8');
    expect(text).toContain('INV-2026-0047');
    expect(text).toContain('Bill to: Faisal General Store');
    expect(text).toMatch(/2 x 2,450\.00 +4,900\.00/);
    expect(text).toMatch(/Balance due +Rs 4,900\.00/);
  });

  it('writes Paid and Void as a line', () => {
    const text = (status: Invoice['status']) =>
      receiptLines(invoiceReceiptDocument(invoice({ status }), null, company), 42)
        .map(l => l.text)
        .join('\n');
    expect(text('paid')).toContain('*** PAID ***');
    expect(text('void')).toContain('*** VOID ***');
  });
});

describe('receipt page', () => {
  it('is exactly as long as its lines, on an 80 or 58 mm roll', () => {
    const lines = receiptLines(invoiceReceiptDocument(invoice(), null, company), 42);
    const page = buildReceiptHtml(lines, 'receipt80');
    const lineHeight = Math.round(receiptFontSize('receipt80') * 1.3 * 100) / 100;
    expect(page.width).toBe(227);
    expect(page.height).toBe(Math.ceil(10 + lines.length * lineHeight + 18));
    expect(buildReceiptHtml(lines, 'receipt58').width).toBe(164);
    const more = receiptLines(invoiceReceiptDocument(invoice({ notes: 'A\nB\nC\nD' }), null, company), 42);
    expect(buildReceiptHtml(more, 'receipt80').height).toBeGreaterThan(page.height);
  });

  it('escapes what it prints', () => {
    expect(buildReceiptHtml([{ text: '<b>&' }], 'receipt80').html).toContain('&lt;b&gt;&amp;');
  });
});

describe('sheet documents', () => {
  const printToFile = Print.printToFileAsync as jest.Mock;
  const FileMock = File as unknown as jest.Mock;
  let pagesInFile = 1;

  beforeEach(() => {
    jest.clearAllMocks();
    pagesInFile = 1;
    printToFile.mockImplementation(async () => ({ uri: `file:///tmp/${printToFile.mock.calls.length}.pdf`, numberOfPages: 1 }));
    // The written PDF, as pdfFilePageCount reads it: one page object per page.
    FileMock.mockImplementation(() => ({
      bytes: async () => new TextEncoder().encode('%PDF-1.4 ' + '<< /Type /Page >> '.repeat(pagesInFile) + '/Type /Pages'),
      exists: false,
      move: jest.fn(),
      uri: 'file:///cache/out.pdf',
    }));
  });

  const build = ({ compact }: { compact: boolean }) =>
    `<html><head><style>.doc{}</style></head><body><div class="doc">${compact ? 'C' : 'F'}:</div></body></html>`;

  it('prints a full page on A4 — not the US Letter expo-print falls back to', async () => {
    await printSheetToFile(build, setup({}));
    expect(printToFile).toHaveBeenCalledWith(expect.objectContaining({ width: 595, height: 842 }));
  });

  it("puts a short document — the customer's copy only — on the top half of one sheet", async () => {
    const res = await printSheetToFile(build, setup({ size: 'half' }));
    expect(printToFile).toHaveBeenCalledTimes(2);
    expect(printToFile.mock.calls[0][0]).toEqual(expect.objectContaining({ width: 595, height: 421 }));
    const sheet = printToFile.mock.calls[1][0];
    expect(sheet).toEqual(expect.objectContaining({ width: 595, height: 842 }));
    // One copy on the sheet: no office copy, no copy label.
    expect(sheet.html.match(/class="slot"/g)).toHaveLength(1);
    expect(sheet.html).not.toMatch(/copy/i);
    expect(res.note).toBeUndefined();
  });

  it('prints a half page alone when the printer holds A5', async () => {
    const res = await printSheetToFile(build, setup({ size: 'half', halfPagePaper: 'own' }));
    expect(printToFile).toHaveBeenCalledTimes(1);
    expect(printToFile.mock.calls[0][0].html).toContain('C:');
    expect(res.uri).toBe('file:///tmp/1.pdf');
  });

  it('prints a document too long for half a page on a full page, and says so', async () => {
    pagesInFile = 2;
    const res = await printSheetToFile(build, setup({ size: 'half' }));
    const last = printToFile.mock.calls[printToFile.mock.calls.length - 1][0];
    expect(last).toEqual(expect.objectContaining({ width: 595, height: 842 }));
    expect(last.html).toContain('F:');
    expect(res.note).toBe(TOO_LONG_FOR_HALF);
  });

  it('cuts the sheet at its middle on Letter too', () => {
    const html = halfOnSheetHtml(build({ compact: true }), 'letter');
    expect(html).toContain('height: 396pt');
    expect(html).toContain('size: 612pt 792pt');
  });

  it('prints an invoice receipt on its roll, no sheet involved', async () => {
    await generateInvoicePdf({ invoice: invoice(), company, setup: setup({ size: 'receipt80' }) });
    expect(printToFile).toHaveBeenCalledTimes(1);
    expect(printToFile.mock.calls[0][0].width).toBe(227);
    expect(printToFile.mock.calls[0][0].html).toContain('Basmati Rice');
  });
});

describe('invoice letterhead', () => {
  it("names the tax number with the company's own label", () => {
    expect(buildInvoiceHtml({ invoice: invoice(), company: { ...company, taxIdLabel: 'TRN' } })).toContain(
      'TRN: 1234567-8',
    );
    expect(buildInvoiceHtml({ invoice: invoice(), company: { ...company, taxIdLabel: undefined } })).toContain(
      'Tax ID: 1234567-8',
    );
  });

  it('prints no copy label: a half page is the customer\'s copy only', () => {
    expect(buildInvoiceHtml({ invoice: invoice(), company, compact: true })).not.toMatch(/customer copy|office copy/i);
  });
});
