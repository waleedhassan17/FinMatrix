// The app's web build has no printToFileAsync: sharing a document there opens
// the browser's print dialog with its HTML instead of failing.

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(), printAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: {} }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));

import { Platform } from 'react-native';
import * as Print from 'expo-print';

import { shareInvoicePdf } from '../invoiceShare';
import type { Invoice } from '../../types';

const invoice = {
  id: 'i1',
  invoiceNumber: 'INV-1',
  customerName: 'Faisal Traders',
  issueDate: '2026-12-03',
  dueDate: '2026-12-03',
  status: 'sent',
  lines: [{ id: 'l1', itemId: '', itemName: 'Rice', description: 'Rice', quantity: 1, unitPrice: 100, taxRate: 0, amount: 100 }],
  subtotal: 100,
  taxAmount: 0,
  discountType: 'none',
  discountValue: 0,
  discountAmount: 0,
  total: 100,
  amountPaid: 0,
  notes: '',
} as unknown as Invoice;

describe('sharing on the web build', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });

  it('prints the HTML through the browser rather than writing a file', async () => {
    Platform.OS = 'web';
    const res = await shareInvoicePdf({ invoice, company: { name: 'Warehouse Co', addressLine1: '' } });
    expect(res.shared).toBe(true);
    expect(Print.printToFileAsync).not.toHaveBeenCalled();
    expect(Print.printAsync).toHaveBeenCalledWith({ html: expect.stringContaining('INV-1') });
  });

  it('prints a receipt at its roll size there too', async () => {
    Platform.OS = 'web';
    await shareInvoicePdf({
      invoice,
      company: { name: 'Warehouse Co', addressLine1: '' },
      setup: { sheet: 'a4', size: 'receipt58', halfPagePaper: 'shared' },
    });
    const html = (Print.printAsync as jest.Mock).mock.calls.at(-1)[0].html;
    expect(html).toContain('@page { size: 164pt');
  });
});
