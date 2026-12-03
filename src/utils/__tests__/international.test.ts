// FinMatrix serves businesses in any country: amounts follow the company's
// home currency, phones take any country's number, and the country list
// that fills in the registration form is internally consistent.

import { amountWords, formatCurrency } from '../formatters';
import { currencyLabel, homeCurrency, minorUnits, setHomeCurrency } from '../currency';
import { isValidPhone, joinPhone, normalizePhone, splitPhone, formatPhoneForDisplay } from '../phone';
import { COUNTRIES, CURRENCIES, countryByCode, countryByName, countryFromLocale } from '../../config/countries';
import { parenNegative } from '../../components/reports/reportFormat';
import { PASSWORD_REGEX } from '../../models/authModel';

jest.mock('../../networks/auth/authNetwork', () => ({}));

afterEach(() => setHomeCurrency(null));

describe('amounts in the company currency', () => {
  it('is Rs, two decimals and lakh/crore for a Pakistani company (and by default)', () => {
    setHomeCurrency(null);
    expect(homeCurrency()).toBe('PKR');
    expect(formatCurrency(1395316450)).toBe('Rs 1,395,316,450.00');
    expect(formatCurrency(-40)).toBe('-Rs 40.00');
    expect(currencyLabel()).toBe('Rs');
    expect(amountWords(1150000)).toBe('11 lakh 50 thousand');
  });

  it('follows the company: the ISO code, its decimals, and millions', () => {
    setHomeCurrency('aed');
    expect(formatCurrency(1250.5)).toBe('AED 1,250.50');
    expect(parenNegative(-1250.5)).toContain('AED');
    expect(currencyLabel()).toBe('AED');
    expect(amountWords(1150000)).toBe('1 million 150 thousand');
    expect(amountWords(2500000000)).toBe('2 billion 500 million');

    setHomeCurrency('JPY');
    expect(minorUnits()).toBe(0);
    expect(formatCurrency(1250.4)).toBe('JPY 1,250');

    setHomeCurrency('KWD');
    expect(formatCurrency(12.5)).toBe('KWD 12.500');
  });

  it('ignores a malformed code rather than printing it', () => {
    setHomeCurrency('Rs');
    expect(homeCurrency()).toBe('PKR');
  });

  it('an explicit prefix still wins (a bare figure under a currency header)', () => {
    setHomeCurrency('USD');
    expect(formatCurrency(5, '')).toBe('5.00');
  });
});

describe('phones from any country', () => {
  it('keeps every Pakistani form working', () => {
    expect(normalizePhone('0312-4890176')).toBe('+923124890176');
    expect(isValidPhone('0312 4890176')).toBe(true);
    expect(isValidPhone('042 35761234')).toBe(false);
    expect(isValidPhone('042 35761234', { allowLandline: true })).toBe(true);
    expect(formatPhoneForDisplay('+923124890176')).toBe('0312 4890176');
  });

  it('accepts other countries in E.164, however typed', () => {
    expect(normalizePhone('00971 50 123 4567')).toBe('+971501234567');
    expect(isValidPhone('+971 50 123 4567')).toBe(true);
    expect(isValidPhone('+1 415 555 2671')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
  });

  it('joins a dial code and a local number, dropping the trunk 0 (not in Italy)', () => {
    expect(joinPhone('+971', '050 123 4567')).toBe('+971501234567');
    expect(joinPhone('+44', '07911 123456')).toBe('+447911123456');
    expect(joinPhone('+39', '06 1234 5678')).toBe('+390612345678');
    expect(joinPhone('+971', '+971 50 123 4567')).toBe('+971501234567');
    expect(joinPhone('+971', '')).toBeUndefined();
  });

  it('splits a stored number back, preferring the expected code', () => {
    expect(splitPhone('+971501234567', '+92')).toEqual({ dialCode: '+971', national: '501234567' });
    expect(splitPhone('+14155552671', '+1')).toEqual({ dialCode: '+1', national: '4155552671' });
    expect(splitPhone('', '+44')).toEqual({ dialCode: '+44', national: '' });
  });
});

describe('the country list', () => {
  it('has unique codes, real dial codes, 3-letter currencies and real time zones', () => {
    const codes = new Set(COUNTRIES.map(c => c.code));
    expect(codes.size).toBe(COUNTRIES.length);
    const currencies = new Set(CURRENCIES.map(c => c.code));
    for (const c of COUNTRIES) {
      expect(c.code).toMatch(/^[A-Z]{2}$/);
      expect(c.dialCode).toMatch(/^\+[1-9]\d{0,3}$/);
      expect(c.currency).toMatch(/^[A-Z]{3}$/);
      expect(currencies.has(c.currency)).toBe(true);
      expect(c.timeZones.length).toBeGreaterThan(0);
      for (const z of c.timeZones) {
        expect(() => new Intl.DateTimeFormat('en', { timeZone: z })).not.toThrow();
      }
      expect(c.fiscalYearStartMonth).toBeGreaterThanOrEqual(1);
      expect(c.fiscalYearStartMonth).toBeLessThanOrEqual(12);
    }
  });

  it('fills in what differs by country', () => {
    expect(countryByCode('PK')).toMatchObject({ currency: 'PKR', taxIdLabel: 'NTN', fiscalYearStartMonth: 7, dialCode: '+92' });
    expect(countryByCode('ae')).toMatchObject({ currency: 'AED', taxIdLabel: 'TRN', timeZones: ['Asia/Dubai'] });
    expect(countryByCode('GB')?.taxIdLabel).toBe('VAT number');
    expect(countryByCode('US')?.timeZones[0]).toBe('America/New_York');
  });

  it('reads stored names and locale tags', () => {
    expect(countryByName('Pakistan')?.code).toBe('PK');
    expect(countryByName('united arab emirates')?.code).toBe('AE');
    expect(countryFromLocale('en-AE')?.code).toBe('AE');
    expect(countryFromLocale('en')).toBeUndefined();
  });
});

describe('choosing a new password', () => {
  it('accepts any length from eight up (it used to accept exactly eight)', () => {
    expect(PASSWORD_REGEX.test('Abcdefg1')).toBe(true);
    expect(PASSWORD_REGEX.test('Abcdefgh12345')).toBe(true);
    expect(PASSWORD_REGEX.test('Abcdef1')).toBe(false);
    expect(PASSWORD_REGEX.test('abcdefgh1')).toBe(false);
  });
});
