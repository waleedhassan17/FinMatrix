// ═══════════════════════════════════════════════════════
// FinMatrix — Company details (register a business)
// ═══════════════════════════════════════════════════════
// One form, then the company exists. FinMatrix serves businesses in any
// country, so the country comes first and fills in everything that differs by
// country — the home currency, the time zone, the month the financial year
// starts, what the tax number is called and the phone's dial code — each of
// which stays editable. The server stores them (companies.home_currency,
// company_settings.timezone / tax_id_label) and every amount, "today" and
// document of the company follows them from then on.
//
// What is typed is kept in a persisted draft (createCompanySlice), so a reload
// or an expired session does not lose it; it is cleared once the company is
// created. (This screen once had agency and review steps; only this first step
// was ever reachable, and the others are gone.)

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  AuthLayout,
  AuthHeader,
  AuthFooterBar,
  AuthCard,
  AuthField,
  AuthPhoneField,
  AuthSelect,
  AuthSectionLabel,
  AuthNotice,
  AUTH,
} from '../../../components/auth/AuthUI';
import { isValidPhone, joinPhone, PHONE_MESSAGE } from '../../../utils/phone';
import {
  COUNTRIES,
  CURRENCIES,
  countryByCode,
  countryByName,
  currencyByCode,
  timeZoneCity,
} from '../../../config/countries';
import { deviceCountryCode } from '../../../utils/deviceRegion';
import { useAppDispatch, useAppSelector } from '../../../hooks/useReduxHooks';
import { createCompany, type CompanyData, type CompanyMember } from '../companySlice';
import { setUser } from '../authSlice';
import {
  setDraftField,
  clearCompanyDraft,
  selectCompanyDraft,
  selectDraftOwnerId,
  type CompanyDraftField,
} from './createCompanySlice';
import { dummyDeliveryPersonnel } from '../../../models/deliveryModel';
import { setStoredCompanyId } from '../../../utils/storageUtils';
import { createCompanyAPI } from '../../../networks/auth/authNetwork';
import { refreshSessionTokens } from '../../../networks/network/apiHelpers';
import type { RootStackParamList } from '../../../types';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateCompany'>;

const INDUSTRIES = [
  { label: 'Manufacturing', value: 'Manufacturing' },
  { label: 'Supply chain', value: 'Supply Chain' },
  { label: 'Distribution', value: 'Distribution' },
  { label: 'Retail', value: 'Retail' },
  { label: 'Services', value: 'Services' },
  { label: 'Other', value: 'Other' },
];

// Matches backend LEGAL_STRUCTURES.
const LEGAL_STRUCTURES = [
  { label: 'Sole proprietor', value: 'sole_proprietor' },
  { label: 'Limited liability company', value: 'llc' },
  { label: 'Partnership', value: 'partnership' },
  { label: 'Corporation', value: 'corporation' },
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
].map((label, i) => ({ label, value: String(i + 1) }));

const COUNTRY_OPTIONS = COUNTRIES.map(c => ({ label: c.name, value: c.code }));
const CURRENCY_OPTIONS = CURRENCIES.map(c => ({ label: c.name, value: c.code, detail: c.code }));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CreateCompanyScreen: React.FC<Props> = ({ navigation, route }) => {
  // Rides into the create payload; the server coerces it to warehouse.
  const companyType = route.params?.companyType;
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.auth.user);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isCreating, setIsCreating] = useState(false);
  // Server-side failures show in a notice at the top of the form.
  const [submitError, setSubmitError] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  const draft = useAppSelector(selectCompanyDraft);
  const draftOwnerId = useAppSelector(selectDraftOwnerId);
  const userId = user?.uid ?? null;

  // A draft belongs to whoever typed it. If a different account signs in on
  // this device, drop it rather than showing them someone else's details.
  useEffect(() => {
    if (draftOwnerId && userId && draftOwnerId !== userId) {
      dispatch(clearCompanyDraft());
    }
  }, [draftOwnerId, userId, dispatch]);

  const setField = useCallback(
    (field: CompanyDraftField, value: string) => {
      dispatch(setDraftField({ field, value, userId }));
    },
    [dispatch, userId],
  );

  // ── The country, and what it fills in ──
  // A draft saved by an older build has no code, only a name (or nothing).
  const [guessed] = useState(deviceCountryCode);
  const country =
    countryByCode(draft.countryCode) ??
    countryByName(draft.country) ??
    countryByCode(guessed) ??
    COUNTRIES[0];
  const currency = currencyByCode(draft.currency)?.code ?? country.currency;
  const timeZone = country.timeZones.includes(draft.timeZone)
    ? draft.timeZone
    : country.timeZones[0];
  const fiscalMonth = draft.fiscalYearStartMonth || String(country.fiscalYearStartMonth);
  const phoneCountry = countryByCode(draft.phoneCountry) ?? country;

  const chooseCountry = (code: string) => {
    const next = countryByCode(code);
    if (!next) return;
    setField('countryCode', next.code);
    setField('country', next.name);
    // A new country brings its own defaults; the old choices no longer apply.
    setField('currency', '');
    setField('timeZone', '');
    setField('fiscalYearStartMonth', '');
    setField('phoneCountry', '');
  };

  const zoneOptions = country.timeZones.map(z => ({ label: timeZoneCity(z), value: z, detail: z }));

  const phoneE164 = joinPhone(phoneCountry.dialCode, draft.phone);

  const clear = (field: string) => {
    if (errors[field]) setErrors(p => ({ ...p, [field]: '' }));
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!draft.companyName.trim()) errs.companyName = 'Enter the business name';
    if (!draft.street.trim()) errs.street = 'Enter the street address';
    if (!draft.city.trim()) errs.city = 'Enter the city';
    // Company phones are legitimately landlines as well as mobiles.
    if (!draft.phone.trim()) errs.phone = 'Enter the business phone number';
    else if (!isValidPhone(phoneE164, { allowLandline: true })) errs.phone = PHONE_MESSAGE;
    if (!draft.email.trim()) errs.email = 'Enter the business email';
    else if (!EMAIL_RE.test(draft.email.trim())) errs.email = 'Enter a valid email address';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreate = async () => {
    if (!user || isCreating) return;
    setIsCreating(true);
    try {
      const backendCompany = await createCompanyAPI({
        name: draft.companyName.trim(),
        industry: draft.industry || undefined,
        companyType,
        legalStructure: draft.legalStructure || undefined,
        address: {
          street: draft.street.trim(),
          city: draft.city.trim(),
          state: draft.stateProv.trim() || undefined,
          postalCode: draft.zipCode.trim() || undefined,
          country: country.name,
        },
        // E.164 — the server stores this shape.
        phone: phoneE164,
        email: draft.email.trim(),
        taxId: draft.taxId.trim() || undefined,
        homeCurrency: currency,
        timezone: timeZone,
        taxIdLabel: country.taxIdLabel,
        fiscalYearStartMonth: Number(fiscalMonth),
      });

      // The server's id or nothing: an invented one would send every later
      // request for a company that does not exist.
      const companyId: string | undefined = backendCompany?.id ?? backendCompany?.companyId;
      if (!companyId) {
        throw new Error('The company could not be created. Please try again.');
      }
      await setStoredCompanyId(companyId);

      const now = new Date().toISOString();
      const adminMember: CompanyMember = {
        userId: user.uid,
        role: 'admin',
        displayName: user.displayName,
        email: user.email,
        phone: user.phoneNumber,
        joinedAt: now,
      };
      const companyData: CompanyData = {
        companyId,
        name: draft.companyName.trim(),
        industry: draft.industry,
        address: draft.street.trim(),
        city: draft.city.trim(),
        state: draft.stateProv.trim(),
        zipCode: draft.zipCode.trim(),
        country: country.name,
        phone: phoneE164 ?? '',
        email: draft.email.trim(),
        website: draft.website.trim(),
        taxId: draft.taxId.trim(),
        logo: null,
        inviteCode: '',
        agencies: [],
        members: [adminMember],
        deliveryPersonnel: [...dummyDeliveryPersonnel.map(dp => ({ ...dp, companyId }))],
        createdAt: now,
      };

      // The company row now exists — the local draft has served its purpose.
      dispatch(clearCompanyDraft());
      dispatch(createCompany(companyData));

      // Onboarding ends with a choice, not a submit: marking the company a
      // draft moves BaseNavigator onto its draft branch, which opens on
      // StartPath. No navigate() — the status change IS the hand-off. The
      // token is re-issued first so it names the new company; the currency
      // rides along so amounts are in it from the first screen.
      await refreshSessionTokens();
      dispatch(setUser({ ...user, companyId, companyStatus: 'draft', homeCurrency: currency }));
      setIsCreating(false);
    } catch (err: unknown) {
      setIsCreating(false);
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to create the company. Please try again.',
      );
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true }));
    }
  };

  const handleSubmit = () => {
    setSubmitError('');
    if (validate()) void handleCreate();
  };

  const field = (name: CompanyDraftField, errorKey: string = name) => ({
    value: draft[name] ?? '',
    onChangeText: (t: string) => {
      setField(name, t);
      clear(errorKey);
    },
    error: errors[errorKey],
  });

  const currencyName = currencyByCode(currency)?.name;

  return (
    <AuthLayout
      scrollRef={scrollRef}
      header={
        <AuthHeader
          title="Company details"
          subtitle="Your country sets the currency, time zone and tax details your books use."
          onBack={() => navigation.goBack()}
        />
      }
      footer={
        <AuthFooterBar
          primary={{
            label: 'Create company',
            onPress: handleSubmit,
            loading: isCreating,
            loadingLabel: 'Creating company',
          }}
        />
      }>
      {submitError ? <AuthNotice tone="error" message={submitError} /> : null}

      <AuthSectionLabel>Business</AuthSectionLabel>
      <AuthCard>
        <AuthField
          label="Business name"
          {...field('companyName')}
          autoCapitalize="words"
          autoComplete="organization"
          textContentType="organizationName"
        />
        <AuthSelect
          label="Industry (optional)"
          options={INDUSTRIES}
          value={draft.industry}
          onChange={v => setField('industry', v)}
          placeholder="Select an industry"
        />
        <AuthSelect
          label="Legal structure (optional)"
          options={LEGAL_STRUCTURES}
          value={draft.legalStructure}
          onChange={v => setField('legalStructure', v)}
          placeholder="Select a legal structure"
        />
      </AuthCard>

      <AuthSectionLabel>Location</AuthSectionLabel>
      <AuthCard>
        <AuthSelect
          label="Country"
          options={COUNTRY_OPTIONS}
          value={country.code}
          onChange={chooseCountry}
          searchable
          testID="company-country"
        />
        <AuthField
          label="Street address"
          {...field('street')}
          autoComplete="street-address"
          textContentType="fullStreetAddress"
        />
        <View style={s.row}>
          <View style={s.half}>
            <AuthField label="City" {...field('city')} textContentType="addressCity" />
          </View>
          <View style={s.half}>
            <AuthField
              label="State / region (optional)"
              {...field('stateProv', 'state')}
              textContentType="addressState"
            />
          </View>
        </View>
        <AuthField
          label="Postal code (optional)"
          {...field('zipCode')}
          autoCapitalize="characters"
          autoComplete="postal-code"
          textContentType="postalCode"
        />
      </AuthCard>

      <AuthSectionLabel>Accounting</AuthSectionLabel>
      <AuthCard>
        <AuthSelect
          label="Home currency"
          options={CURRENCY_OPTIONS}
          value={currency}
          onChange={v => setField('currency', v)}
          display={currencyName ? `${currency} · ${currencyName}` : currency}
          hint="Every amount is kept in this currency. It can't change once transactions are recorded."
          searchable
          testID="company-currency"
        />
        <AuthSelect
          label="Financial year starts in"
          options={MONTHS}
          value={fiscalMonth}
          onChange={v => setField('fiscalYearStartMonth', v)}
        />
        {zoneOptions.length > 1 ? (
          <AuthSelect
            label="Time zone"
            options={zoneOptions}
            value={timeZone}
            onChange={v => setField('timeZone', v)}
            display={`${timeZoneCity(timeZone)} (${timeZone})`}
            hint="Sets which day a transaction is dated."
            searchable={zoneOptions.length > 8}
          />
        ) : (
          <AuthField
            label="Time zone"
            value={`${timeZoneCity(timeZone)} (${timeZone})`}
            editable={false}
            hint="Sets which day a transaction is dated."
          />
        )}
        <AuthField
          label={`${country.taxIdLabel} (optional)`}
          {...field('taxId')}
          autoCapitalize="characters"
          autoCorrect={false}
        />
      </AuthCard>

      <AuthSectionLabel>Contact</AuthSectionLabel>
      <AuthCard>
        <AuthPhoneField
          label="Business phone"
          country={phoneCountry.code}
          onCountryChange={c => setField('phoneCountry', c)}
          value={draft.phone}
          onChangeText={t => {
            setField('phone', t);
            clear('phone');
          }}
          error={errors.phone}
        />
        <AuthField
          label="Business email"
          {...field('email')}
          placeholder="accounts@company.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
        />
      </AuthCard>
    </AuthLayout>
  );
};

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: AUTH.space.md },
  half: { flex: 1 },
});

export default CreateCompanyScreen;
