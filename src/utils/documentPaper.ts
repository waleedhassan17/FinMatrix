// ═══════════════════════════════════════════════════════
// FinMatrix — Paper sizes for printed documents
// ═══════════════════════════════════════════════════════
// A company chooses how its documents print (company_settings.print_preferences
// on the server: FinMatrix-Backend src/common/pdf/paper-size.ts). The web has
// the same values in src/features/pdf/paper.ts — change all three together.
//
//   sheet          the paper an ordinary printer holds: A4, or US Letter
//   size           full sheet · half sheet · 80 mm / 58 mm receipt roll
//   halfPagePaper  a half page on the top half of the printer's sheet with a
//                  line to cut along ('shared'), or alone on A5 ('own')
//
// A half page is the customer's copy only: the business keeps its record in
// FinMatrix.
//
// expo-print lays a document out on exactly the page it is given (width and
// height in points), so every generator passes one from here. Without it the
// page was US Letter, whatever the company's country.

import { countryByCode, countryByName } from '../config/countries';

export type PaperSheet = 'a4' | 'letter';
export type DocumentSize = 'full' | 'half' | 'receipt80' | 'receipt58';
export type HalfPagePaper = 'shared' | 'own';
export type ReceiptSize = Extract<DocumentSize, 'receipt80' | 'receipt58'>;

/** company_settings.print_preferences. Every field optional: unset = default. */
export interface PrintPreferences {
  sheet?: PaperSheet;
  /** Default for invoices, payment receipts and credit memos. */
  salesSize?: DocumentSize;
  halfPagePaper?: HalfPagePaper;
}

/** What prints, once the device's choice, the company's and the defaults are weighed. */
export interface PrintSetup {
  sheet: PaperSheet;
  size: DocumentSize;
  halfPagePaper: HalfPagePaper;
}

/** Every size, for the documents handed over at a counter. */
export const SALES_SIZES: readonly DocumentSize[] = ['full', 'half', 'receipt80', 'receipt58'];
/** Full and half page, for documents a receipt would not suit. */
export const SHEET_SIZES: readonly DocumentSize[] = ['full', 'half'];
/** Full page only: long tables that half a page would cut up. */
export const FULL_ONLY: readonly DocumentSize[] = ['full'];

export const SIZE_LABEL: Record<DocumentSize, string> = {
  full: 'Full page',
  half: 'Half page',
  receipt80: 'Receipt · 80 mm',
  receipt58: 'Receipt · 58 mm',
};

export const SHEET_LABEL: Record<PaperSheet, string> = { a4: 'A4', letter: 'Letter' };

const SIZE_HINT: Record<DocumentSize, string> = {
  full: 'A whole sheet. For long or formal documents.',
  half: "The customer's copy on half a sheet; cut along the line.",
  receipt80: 'A receipt-printer roll, only as long as the document.',
  receipt58: 'A small receipt roll, for handheld printers.',
};

/** One line on what a size prints — the half page as the company prints it. */
export const sizeHint = (size: DocumentSize, halfPagePaper: HalfPagePaper = 'shared'): string =>
  size === 'half' && halfPagePaper === 'own' ? 'Half a sheet, on its own A5 page.' : SIZE_HINT[size];

/** Width × height of each sheet, in points. */
export const SHEET_POINTS: Record<PaperSheet, readonly [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/** Receipt roll widths in points (80 mm and 58 mm). */
export const RECEIPT_WIDTH: Record<ReceiptSize, number> = {
  receipt80: 226.77,
  receipt58: 164.41,
};

/** Characters per receipt line: the 48 / 32 a thermal printer prints, less the margins. */
export const RECEIPT_COLUMNS: Record<ReceiptSize, number> = {
  receipt80: 42,
  receipt58: 32,
};

export const isReceipt = (size: DocumentSize): size is ReceiptSize =>
  size === 'receipt80' || size === 'receipt58';

/**
 * The page expo-print lays a full or half sheet on, in whole points (Android's
 * expo-print takes integers): A4 595 × 842, its half 595 × 421; Letter 612 ×
 * 792, its half 612 × 396. Half keeps the width and halves the height.
 */
export function printSize(
  sheet: PaperSheet = 'a4',
  size: 'full' | 'half' = 'full',
  orientation: 'portrait' | 'landscape' = 'portrait',
): { width: number; height: number } {
  const [w, h] = SHEET_POINTS[sheet].map(Math.round);
  if (size === 'half') return { width: w, height: Math.round(h / 2) };
  return orientation === 'landscape' ? { width: h, height: w } : { width: w, height: h };
}

/** Countries whose offices use US Letter rather than A4 (ISO codes). */
const LETTER_COUNTRIES = new Set([
  'US', 'CA', 'MX', 'PH', 'CL', 'CO', 'VE', 'GT', 'DO', 'CR', 'PA', 'SV', 'NI', 'HN', 'PR',
]);

/** The sheet a country's printers hold: Letter across most of the Americas, A4 elsewhere. */
export function defaultSheetFor(country: string | null | undefined): PaperSheet {
  const code = (countryByName(country) ?? countryByCode(country))?.code;
  return code && LETTER_COUNTRIES.has(code) ? 'letter' : 'a4';
}

const known = <T extends string>(v: unknown, of: readonly T[]): v is T =>
  typeof v === 'string' && (of as readonly string[]).includes(v);

/** Only the choices the company actually made, each one known. */
export function mapPrintPreferences(raw: unknown): PrintPreferences {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: PrintPreferences = {};
  if (known(r.sheet, ['a4', 'letter'] as const)) out.sheet = r.sheet;
  if (known(r.salesSize, SALES_SIZES)) out.salesSize = r.salesSize;
  if (known(r.halfPagePaper, ['shared', 'own'] as const)) out.halfPagePaper = r.halfPagePaper;
  return out;
}

/**
 * The size a document prints at: this device's last choice for the kind, else
 * the company's sales default (for the kinds that take it), else full page —
 * and never a size the document does not offer.
 */
export function resolvePrintSetup(input: {
  allowed: readonly DocumentSize[];
  device?: DocumentSize | null;
  company?: PrintPreferences | null;
  salesDocument?: boolean;
  country?: string | null;
}): PrintSetup {
  const { allowed, device, company } = input;
  const chosenSheet = company?.sheet;
  const sheet = known(chosenSheet, ['a4', 'letter'] as const) ? chosenSheet : defaultSheetFor(input.country);
  const chosenHalf = company?.halfPagePaper;
  const halfPagePaper = known(chosenHalf, ['shared', 'own'] as const) ? chosenHalf : 'shared';
  const candidates = [device, input.salesDocument ? company?.salesSize : undefined, 'full'];
  const size =
    candidates.find((c): c is DocumentSize => known(c, SALES_SIZES) && allowed.includes(c)) ?? 'full';
  return { sheet, size, halfPagePaper };
}

// ─── The signed-in company's sheet ──────────────────────
// Like the home currency (utils/currency.ts): the store keeps it current
// (store.ts subscribes), so statements, summaries and reports — which only
// ever print full-page — take the company's sheet without every screen
// passing it.

let currentSheet: PaperSheet = 'a4';

export const setCompanySheet = (sheet: PaperSheet | null | undefined): void => {
  currentSheet = sheet === 'letter' ? 'letter' : 'a4';
};

/** The sheet the signed-in company prints on: its choice, else its country's. A4 until known. */
export const companySheet = (): PaperSheet => currentSheet;

/** A full page on the company's sheet — what a document prints at before anything is chosen. */
export const defaultPrintSetup = (): PrintSetup => ({
  sheet: companySheet(),
  size: 'full',
  halfPagePaper: 'shared',
});
