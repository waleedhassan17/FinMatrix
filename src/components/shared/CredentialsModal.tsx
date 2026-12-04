// ═══════════════════════════════════════════════════════
// FinMatrix — A sign-in to hand over: username and password
// ═══════════════════════════════════════════════════════
// Staff and riders have no inbox and no self-service reset: the owner who made
// the account keeps the credential and hands it over. The server keeps an
// encrypted copy and records every time it is shown, so it can be shown again
// whenever the holder forgets it — this is that one window, for a new account,
// a reset, and "show it again", on the staff and the rider screens alike.
// The web's counterpart is CredentialsDialog.

import React, { useEffect, useRef, useState } from 'react';
import { Modal, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';

import CustomButton from '../../Custom-Components/CustomButton';
import { THEME } from '../../theme';

const { colors, radius, spacing, typography } = THEME;

export interface CredentialsModalProps {
  visible: boolean;
  title: string;
  message: string;
  username: string | null;
  /** Null when the server holds no copy: `missingPassword` is shown instead. */
  password: string | null;
  missingPassword?: string;
  /** First line of a shared message, e.g. "FinMatrix rider login". Omit for no Share button. */
  shareHeading?: string;
  onClose: () => void;
}

const CredentialRow: React.FC<{ label: string; value: string | null; missing: string }> = ({
  label,
  value,
  missing,
}) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copy = async () => {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    // Said on the row itself: an alert or toast over this window would hide it.
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      {value ? (
        <TouchableOpacity
          style={styles.value}
          onPress={copy}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${label} ${value}. Tap to copy`}
        >
          <Text style={styles.valueText} selectable>
            {value}
          </Text>
          <View style={styles.copy}>
            <Feather name={copied ? 'check' : 'copy'} size={16} color={colors.actionGreen} />
            <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
          </View>
        </TouchableOpacity>
      ) : (
        <Text style={styles.missing}>{missing}</Text>
      )}
    </View>
  );
};

const CredentialsModal: React.FC<CredentialsModalProps> = ({
  visible,
  title,
  message,
  username,
  password,
  missingPassword = 'Not stored — reset the password to issue a new one.',
  shareHeading,
  onClose,
}) => {
  const share = () => {
    if (!password) return;
    Share.share({
      message: `${shareHeading}\nUsername: ${username ?? ''}\nPassword: ${password}`,
    }).catch(() => {
      /* closed without sharing */
    });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>

          <CredentialRow label="Username" value={username} missing="No username set." />
          <CredentialRow label="Password" value={password} missing={missingPassword} />

          <View style={styles.actions}>
            {shareHeading && password ? (
              <View style={styles.action}>
                <CustomButton title="Share" variant="secondary" size="md" fullWidth onPress={share} />
              </View>
            ) : null}
            <View style={styles.action}>
              <CustomButton title="Done" variant="primary" size="md" fullWidth onPress={onClose} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default CredentialsModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.neutral0,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  title: { ...typography.h3, color: colors.textPrimary },
  message: {
    ...typography.bodySm,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  row: { marginTop: spacing.sm },
  label: { ...typography.labelSm, color: colors.textSecondary, marginBottom: 4 },
  value: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.neutral50,
  },
  valueText: { ...typography.bodyLg, color: colors.textPrimary, flex: 1, marginRight: spacing.sm },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  copyText: { ...typography.labelSm, color: colors.actionGreen },
  missing: { ...typography.bodySm, color: colors.textTertiary },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  action: { flex: 1 },
});
