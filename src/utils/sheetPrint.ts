// ═══════════════════════════════════════════════════════
// FinMatrix — A document on a full or half sheet
// ═══════════════════════════════════════════════════════
// Every sheet document (invoice, estimate, sales order) builds its HTML around
// one `.doc` block. This prints it at the size asked for:
//
//   full   one sheet (A4, or Letter), as before — now the right size, where
//          expo-print used to fall back to US Letter
//   half   the same layout tightened onto half a sheet: the customer's copy
//          only — the business keeps its record in FinMatrix. On the top half
//          of the printer's sheet with a dashed line to cut along, or, for
//          printers holding A5, alone on its own page. A document that will
//          not fit half a sheet prints full-page, so nothing is cut off.
//
// Whether a half fits is read from the PDF expo-print actually wrote: its own
// page estimate on Android mixes CSS pixels with points.

import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { File } from 'expo-file-system';

import { printSize, type PaperSheet, type PrintSetup } from './documentPaper';

export const TOO_LONG_FOR_HALF = 'Too long for half a page, so it printed on a full page.';

/**
 * The full-page layout tightened for half a sheet: the same width and columns,
 * less space between the blocks. Appended after a template's own styles.
 */
export const COMPACT_CSS = `
      @page { margin: 0; }
      .doc { padding: 18px 28px !important; }
      .header { padding-bottom: 10px !important; }
      .company-name { font-size: 17px !important; margin-bottom: 2px !important; }
      .company-meta { line-height: 1.35 !important; }
      .invoice-title, .doc-title { font-size: 20px !important; margin-bottom: 2px !important; }
      .meta-row { margin-top: 10px !important; }
      .bill-to { margin-top: 10px !important; padding: 8px 12px !important; }
      .items { margin-top: 10px !important; }
      .items thead th { padding: 6px 10px !important; }
      .items tbody td { padding: 5px 10px !important; }
      .totals { margin-top: 8px !important; }
      .totals td { padding: 3px 0 !important; }
      .totals .grand td { padding-top: 6px !important; font-size: 13px !important; }
      .notes { margin-top: 10px !important; padding: 8px 10px !important; }
      .footer { margin-top: 12px !important; padding-top: 8px !important; }`;

/** A sheet document's HTML: tightened for half a sheet or not. */
export type SheetHtml = (opts: { compact: boolean }) => string;

const between = (html: string, open: string, close: string): string => {
  const start = html.indexOf(open);
  const end = html.lastIndexOf(close);
  return start >= 0 && end > start ? html.slice(start + open.length, end) : '';
};

/** A half-sheet document on the top half of a full sheet, a dashed line to cut along under it. */
export function halfOnSheetHtml(doc: string, sheet: PaperSheet): string {
  const page = printSize(sheet, 'full');
  const half = printSize(sheet, 'half').height;
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>${between(doc, '<style>', '</style>')}
      @page { size: ${page.width}pt ${page.height}pt; margin: 0; }
      body { margin: 0; position: relative; }
      .slot { height: ${half}pt; overflow: hidden; }
      .cut { position: absolute; left: 14pt; right: 14pt; top: ${half}pt; border-top: 1px dashed #9CA3AF; }
    </style>
  </head>
  <body>
    <div class="slot">${between(doc, '<body>', '</body>')}</div>
    <div class="cut"></div>
  </body>
</html>`;
}

/** Pages in a PDF on disk, counted in the file; null when it cannot be read. */
export async function pdfFilePageCount(uri: string): Promise<number | null> {
  try {
    const bytes = await new File(uri).bytes();
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    const pages = text.match(/\/Type\s*\/Page(?![A-Za-z])/g);
    return pages ? pages.length : null;
  } catch {
    return null;
  }
}

const render = (html: string, page: { width: number; height: number }) =>
  Print.printToFileAsync({ html, base64: false, width: page.width, height: page.height });

/** The printed file, and a note when it came out other than as asked. */
export interface SheetPrintResult {
  uri: string;
  note?: string;
}

/** A sheet document as a PDF file at the size `setup` asks for (see the top of this file). */
export async function printSheetToFile(build: SheetHtml, setup: PrintSetup): Promise<SheetPrintResult> {
  const full = printSize(setup.sheet, 'full');
  if (setup.size === 'half') {
    const half = build({ compact: true });
    const probe = await render(half, printSize(setup.sheet, 'half'));
    const pages = (await pdfFilePageCount(probe.uri)) ?? probe.numberOfPages;
    if (pages <= 1) {
      // On A5 paper the half page is the page; on a full sheet it goes on the top half.
      if (setup.halfPagePaper === 'own') return { uri: probe.uri };
      const { uri } = await render(halfOnSheetHtml(half, setup.sheet), full);
      return { uri };
    }
    const { uri } = await render(build({ compact: false }), full);
    return { uri, note: TOO_LONG_FOR_HALF };
  }
  const { uri } = await render(build({ compact: false }), full);
  return { uri };
}

// ─── Printing, and the app's web build ──────────────────

/**
 * Tell the user a document printed other than as asked. The toast library is
 * loaded only then, so the share utilities stay importable anywhere (it ships
 * untranspiled ES modules that Jest cannot require).
 */
export async function showPrintNote(note: string | undefined): Promise<void> {
  if (!note) return;
  const { default: Toast } = await import('react-native-toast-message');
  Toast.show({ type: 'info', text1: note });
}

/** `html` with its page fixed at `page` points — for the browser's print dialog. */
export function withPageSize(html: string, page: { width: number; height: number }): string {
  return html.replace('</style>', `  @page { size: ${page.width}pt ${page.height}pt; margin: 0; }\n    </style>`);
}

/**
 * The app's web build has no printToFileAsync: the browser prints the HTML,
 * and "Save as PDF" there is the download. A half page prints on its own half
 * sheet: the browser paginates a long one rather than cutting it off, while
 * placing it on a full sheet needs the fit check only a rendered PDF gives.
 */
export function webSheetHtml(build: SheetHtml, setup: PrintSetup): string {
  if (setup.size === 'half') return withPageSize(build({ compact: true }), printSize(setup.sheet, 'half'));
  return withPageSize(build({ compact: false }), printSize(setup.sheet, 'full'));
}

/**
 * Print a document: the system print screen with the generated PDF on a phone
 * (Android's print services, AirPrint), the browser's print dialog on the web.
 * Says so, in words for the user, when it could not.
 */
export async function printGeneratedPdf(
  generate: () => Promise<{ uri: string; note?: string }>,
  webHtml: () => string,
): Promise<{ printed: boolean; note?: string; reason?: string }> {
  try {
    if (Platform.OS === 'web') {
      await Print.printAsync({ html: webHtml() });
      return { printed: true };
    }
    const { uri, note } = await generate();
    await Print.printAsync({ uri });
    return { printed: true, note };
  } catch (err: any) {
    return { printed: false, reason: err?.message || 'The document could not be printed.' };
  }
}
