// ═══════════════════════════════════════════════════════
// FinMatrix — Printing settings
// ═══════════════════════════════════════════════════════
// How the company's documents print: the paper its printer holds, the size
// invoices, payment receipts and credit memos print at, and where half pages
// go. Each choice saves as it is made (company_settings.print_preferences);
// anyone printing can still pick another size for one print, and each phone
// remembers its own. The owner changes these; staff see them.

import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Toast from 'react-native-toast-message';

import { ReportContainer, ReportHeader, SectionCard } from '../../../components/reports/ReportUI';
import { useAppDispatch, useAppSelector } from '../../../hooks/useReduxHooks';
import { selectActiveCompany } from '../../Auth/companySlice';
import { selectUser } from '../../Auth/authSlice';
import {
  loadCompanyPrintPreferences,
  saveCompanyPrintPreferences,
  selectCompanyPrintPreferences,
} from '../../../store/printSlice';
import {
  defaultSheetFor,
  SALES_SIZES,
  SHEET_LABEL,
  SIZE_LABEL,
  sizeHint,
  type PrintPreferences,
} from '../../../utils/documentPaper';
import { THEME } from '../../../utils/theme';

const { colors, spacing, typography, radius } = THEME;

const RadioRow: React.FC<{
  label: string;
  hint?: string;
  on: boolean;
  onPress: () => void;
  disabled?: boolean;
  first?: boolean;
}> = ({ label, hint, on, onPress, disabled, first }) => (
  <TouchableOpacity
    style={[styles.row, !first && styles.rowRule]}
    onPress={onPress}
    disabled={disabled}
    activeOpacity={0.6}
    accessibilityRole="radio"
    accessibilityState={{ checked: on, disabled }}
    accessibilityLabel={label}
  >
    <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
    <View style={styles.rowText}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  </TouchableOpacity>
);

const PrintingSettingsScreen: React.FC = () => {
  const nav = useNavigation();
  const dispatch = useAppDispatch();
  const company = useAppSelector(selectActiveCompany);
  const companyId = company?.companyId ?? null;
  const prefs = useAppSelector(s => selectCompanyPrintPreferences(s, companyId));
  const isOwner = useAppSelector(selectUser)?.role === 'admin';

  useEffect(() => {
    if (companyId) dispatch(loadCompanyPrintPreferences(companyId));
  }, [companyId, dispatch]);

  const sheet = prefs.sheet ?? defaultSheetFor(company?.country);
  const salesSize = prefs.salesSize ?? 'full';
  const halfPagePaper = prefs.halfPagePaper ?? 'shared';

  const save = async (changes: PrintPreferences) => {
    if (!companyId || !isOwner) return;
    const r: any = await dispatch(saveCompanyPrintPreferences({ companyId, changes }));
    if (r?.error) {
      Toast.show({ type: 'error', text1: 'Could not save printing', text2: r.error?.message });
      dispatch(loadCompanyPrintPreferences(companyId));
    } else {
      Toast.show({ type: 'success', text1: 'Printing saved' });
    }
  };

  return (
    <ReportContainer>
      <ReportHeader title="Printing" subtitle="Paper and document sizes" onBack={() => nav.goBack()} />
      <ScrollView style={styles.body} contentContainerStyle={styles.content}>
        {!isOwner ? (
          <Text style={styles.note}>The owner sets these. You can still pick a size each time you print.</Text>
        ) : null}

        <SectionCard title="Paper in your printer" subtitle="Every full and half page is laid out on it" style={styles.card}>
          {(['a4', 'letter'] as const).map((s, i) => (
            <RadioRow
              key={s}
              first={i === 0}
              label={SHEET_LABEL[s]}
              hint={s === 'a4' ? '210 × 297 mm. Most of the world.' : '8.5 × 11 in. The US, Canada and much of Latin America.'}
              on={sheet === s}
              disabled={!isOwner}
              onPress={() => void save({ sheet: s })}
            />
          ))}
        </SectionCard>

        <SectionCard
          title="Invoices and receipts print on"
          subtitle="Invoices, payment receipts and credit memos"
          style={styles.card}
        >
          {SALES_SIZES.map((size, i) => (
            <RadioRow
              key={size}
              first={i === 0}
              label={SIZE_LABEL[size]}
              hint={sizeHint(size, halfPagePaper)}
              on={salesSize === size}
              disabled={!isOwner}
              onPress={() => void save({ salesSize: size })}
            />
          ))}
        </SectionCard>

        <SectionCard title="Half pages" style={styles.card}>
          <RadioRow
            first
            label="Half of a full sheet"
            hint="The customer's copy on the top half, with a line to cut along."
            on={halfPagePaper === 'shared'}
            disabled={!isOwner}
            onPress={() => void save({ halfPagePaper: 'shared' })}
          />
          <RadioRow
            label="On A5 paper"
            hint="On its own A5 sheet, for printers loaded with A5."
            on={halfPagePaper === 'own'}
            disabled={!isOwner}
            onPress={() => void save({ halfPagePaper: 'own' })}
          />
        </SectionCard>

        <Text style={styles.note}>
          Statements and reports always print on a full page. Receipts suit 80 mm and 58 mm receipt printers; a
          Bluetooth one prints through its print app.
        </Text>
      </ScrollView>
    </ReportContainer>
  );
};

const styles = StyleSheet.create({
  body: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xxxl },
  card: { marginBottom: spacing.sm },
  note: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 56, paddingVertical: spacing.xs },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderLight },
  rowText: { flex: 1 },
  label: { ...typography.bodyMd, color: colors.textPrimary },
  hint: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.primary },
});

export default PrintingSettingsScreen;
