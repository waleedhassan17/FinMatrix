// ═══════════════════════════════════════════════════════
// FinMatrix — Share and Print, at the paper size that suits
// ═══════════════════════════════════════════════════════
// The leading icons of a document screen's ActionBar. A document that prints
// at more than one size (an invoice: full page, half page, 80 / 58 mm
// receipt) opens one sheet to pick it — ticked and remembered on this phone —
// with Share PDF or Print beneath. One that prints at a single size skips the
// sheet.

import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import BottomSheet from './BottomSheet';
import { IconButton, PrimaryButton } from '../form/FormUI';
import { usePrintSetup } from '../../hooks/usePrintSetup';
import { SIZE_LABEL, sizeHint, type DocumentSize, type PrintSetup } from '../../utils/documentPaper';
import { THEME } from '../../utils/theme';

const { colors, spacing, typography, radius } = THEME;

type Mode = 'share' | 'print';

export const DocumentOutput: React.FC<{
  /** What the document is ("Invoice", "Estimate"…): each phone remembers a size per kind. */
  kind: string;
  allowed: readonly DocumentSize[];
  /** Invoices, payment receipts and credit memos follow the company's default sales size. */
  salesDocument?: boolean;
  onShare: (setup: PrintSetup) => void | Promise<void>;
  onPrint: (setup: PrintSetup) => void | Promise<void>;
  busy?: boolean;
  disabled?: boolean;
}> = ({ kind, allowed, salesDocument, onShare, onPrint, busy, disabled }) => {
  const { setup, choose } = usePrintSetup({ kind, allowed, salesDocument });
  const [mode, setMode] = useState<Mode | null>(null);
  const [running, setRunning] = useState<Mode | null>(null);

  const run = async (m: Mode, s: PrintSetup) => {
    setMode(null);
    setRunning(m);
    try {
      await (m === 'share' ? onShare(s) : onPrint(s));
    } finally {
      setRunning(null);
    }
  };
  const open = (m: Mode) => (allowed.length > 1 ? setMode(m) : void run(m, setup));

  return (
    <View style={styles.icons}>
      <IconButton
        icon="share-2"
        onPress={() => open('share')}
        accessibilityLabel="Share PDF"
        isLoading={busy || running === 'share'}
        disabled={disabled || running !== null}
      />
      <IconButton
        icon="printer"
        onPress={() => open('print')}
        accessibilityLabel="Print"
        isLoading={running === 'print'}
        disabled={disabled || running !== null}
      />

      <BottomSheet
        visible={mode !== null}
        onClose={() => setMode(null)}
        title={mode === 'print' ? 'Print' : 'Share PDF'}
        subtitle="Paper size"
        footer={
          <PrimaryButton
            title={mode === 'print' ? 'Print' : 'Share PDF'}
            onPress={() => mode && void run(mode, setup)}
          />
        }
      >
        {allowed.map((size, i) => {
          const on = size === setup.size;
          return (
            <TouchableOpacity
              key={size}
              style={[styles.row, i > 0 && styles.rowRule]}
              onPress={() => choose(size)}
              activeOpacity={0.6}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={SIZE_LABEL[size]}
            >
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              <View style={styles.rowText}>
                <Text style={styles.label}>{SIZE_LABEL[size]}</Text>
                <Text style={styles.hint}>{sizeHint(size, setup.halfPagePaper)}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  icons: { flexDirection: 'row', gap: spacing.xs },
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

export default DocumentOutput;
