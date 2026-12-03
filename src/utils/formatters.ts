import dayjs from 'dayjs';
import { currencyPrefix, minorUnits, readsLakhCrore } from './currency';

/**
 * An amount in the company's currency: "Rs 1,234.57", "AED 1,234.57",
 * "JPY 1,235", "-Rs 40.00". The prefix defaults to the signed-in company's
 * (utils/currency.ts); pass '' for a bare figure under a header that already
 * names the currency.
 */
export const formatCurrency = (amount: number, currency: string = currencyPrefix()): string => {
  const sign = amount < 0 ? '-' : '';
  const digits = minorUnits();
  const formatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${sign}${currency}${formatted}`;
};

const QTY_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

/**
 * A stock quantity: `12,500`, `2.5`, `0.125`. Grouped like money, but with no
 * fixed decimals — "3.00 Unit" reads as a price. Mirrors the web's formatQty
 * (models/inventory.ts).
 */
export const formatQty = (qty: number): string =>
  QTY_FORMAT.format(Number.isFinite(qty) ? qty : 0);

export const formatDate = (date: string | Date): string =>
  dayjs(date).format('MMM D, YYYY');

export const formatDateTime = (date: string | Date): string =>
  dayjs(date).format('MMM D, YYYY h:mm A');

export const formatPhoneNumber = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return phone;
};

export const truncateText = (text: string, maxLength: number): string =>
  text.length <= maxLength ? text : text.substring(0, maxLength - 3) + '...';

/**
 * A large amount in words, shown beside an amount box so a missing or extra
 * zero is caught before it is saved. Null below a thousand.
 *
 *   PKR, INR…  "60 lakh", "1 crore 25 lakh", "2 lakh 50 thousand"
 *   elsewhere  "6 million", "12 million 500 thousand", "250 thousand"
 *
 * Mirrors the web's amountWords.
 */
export const amountWords = (amount: number | string | null | undefined): string | null => {
  const value = Math.abs(typeof amount === 'number' ? amount : parseFloat(String(amount ?? '')));
  if (!Number.isFinite(value) || value < 1000) return null;
  const cents = Math.round(value * 100);
  const whole = Math.floor(cents / 100);
  // What is left below a thousand, decimals included.
  const units = (cents % 100_000) / 100;
  const groups: Array<[number, string]> = readsLakhCrore()
    ? [
        [Math.floor(whole / 10_000_000), 'crore'],
        [Math.floor((whole % 10_000_000) / 100_000), 'lakh'],
        [Math.floor((whole % 100_000) / 1000), 'thousand'],
      ]
    : [
        [Math.floor(whole / 1_000_000_000), 'billion'],
        [Math.floor((whole % 1_000_000_000) / 1_000_000), 'million'],
        [Math.floor((whole % 1_000_000) / 1000), 'thousand'],
      ];
  return [
    ...groups.map(([n, word]) => (n ? `${n} ${word}` : '')),
    units ? String(Math.round(units * 100) / 100) : '',
  ]
    .filter(Boolean)
    .join(' ');
};
