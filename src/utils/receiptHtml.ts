// ═══════════════════════════════════════════════════════
// FinMatrix — A receipt as HTML for expo-print
// ═══════════════════════════════════════════════════════
// expo-print lays a document out on a page of the size it is given and cannot
// size one to its content, so a receipt page is sized from its lines: every
// line is one fixed height (white-space: pre, no wrapping — receiptLines has
// already wrapped them), so the content is exactly lines × line height. The
// roll then ends where the receipt does, with no blank tail.

import { THEME } from '../theme/theme';
import { RECEIPT_COLUMNS, RECEIPT_WIDTH, type ReceiptSize } from './documentPaper';
import type { ReceiptLine } from './receiptLines';

/** A monospace face's advance width, as a fraction of the font size (Roboto Mono, Menlo, Courier: 0.6). */
const MONO_ADVANCE = 0.6;
/** Side margin of the roll, in points: about 3.5 mm on 80 mm, 2.8 mm on 58 mm. */
const MARGIN: Record<ReceiptSize, number> = { receipt80: 10, receipt58: 8 };
const PAD_TOP = 10;
/** The tear-off: a receipt printer cuts a little below the last line. */
const PAD_BOTTOM = 18;
const LINE_HEIGHT = 1.3;

/** The font size at which a line of the roll's character count fills its printable width. */
export const receiptFontSize = (size: ReceiptSize): number => {
  const usable = RECEIPT_WIDTH[size] - 2 * MARGIN[size];
  // A hair under, so a full line never overflows on rounding.
  return Math.floor((usable / (RECEIPT_COLUMNS[size] * MONO_ADVANCE)) * 0.99 * 100) / 100;
};

const esc = (v: string): string =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface ReceiptPage {
  html: string;
  /** Whole points: Android's expo-print takes the page size as integers. */
  width: number;
  height: number;
}

/** The receipt's HTML and the page it exactly fills. */
export function buildReceiptHtml(lines: ReceiptLine[], size: ReceiptSize, title = 'Receipt'): ReceiptPage {
  const fontSize = receiptFontSize(size);
  const lineHeight = Math.round(fontSize * LINE_HEIGHT * 100) / 100;
  const width = Math.round(RECEIPT_WIDTH[size]);
  const height = Math.ceil(PAD_TOP + lines.length * lineHeight + PAD_BOTTOM);
  const body = lines
    .map(l => `<div class="l${l.bold ? ' b' : ''}">${l.text.length > 0 ? esc(l.text) : '&nbsp;'}</div>`)
    .join('');
  const html = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${esc(title)}</title>
    <style>
      @page { size: ${width}pt ${height}pt; margin: 0; }
      html, body { margin: 0; padding: 0; background: ${THEME.colors.receiptPaper}; }
      .roll {
        width: ${width}pt;
        padding: ${PAD_TOP}pt ${MARGIN[size]}pt 0;
        box-sizing: border-box;
        font-family: 'Roboto Mono', Menlo, 'Droid Sans Mono', 'Courier New', monospace;
        font-size: ${fontSize}pt;
        line-height: ${lineHeight}pt;
        color: ${THEME.colors.receiptInk};
      }
      .l { height: ${lineHeight}pt; white-space: pre; overflow: hidden; }
      .b { font-weight: 700; }
    </style>
  </head>
  <body><div class="roll">${body}</div></body>
</html>`;
  return { html, width, height };
}
