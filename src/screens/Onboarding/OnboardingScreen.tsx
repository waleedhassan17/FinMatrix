// ═══════════════════════════════════════════════════════
// FinMatrix — Welcome (first launch)
// ═══════════════════════════════════════════════════════
// One calm page, shown once: what FinMatrix is, in one sentence and three
// plain lines, and the two ways forward — in the navy frame every screen after
// it uses. It used to be four dark slides of
// invented dashboards ("Rs 2.4M revenue", made-up shop names), a different
// accent colour on each and a button that changed colour with them — the
// look of a marketing reel, not of the software a business keeps its books in.
//
// Leaving: navigate first, then mark the welcome as seen. Onboarding is a
// conditional route (BaseNavigator), so marking it seen first would remove
// this screen mid-transition.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { AuthLayout, AuthFooterBar, AuthCard, AUTH, AUTH_OVERLAP } from '../../components/auth/AuthUI';
import BrandMark from '../../Custom-Components/BrandMark';
import { THEME } from '../../theme';
import { useAppDispatch } from '../../hooks/useReduxHooks';
import { setOnboardingSeen, setSelectedRole } from '../Auth/authSlice';
import { setRole } from '../RoleSelection/roleSelectionSlice';
import { ROUTES } from '../../navigations-maps/Base';
import type { RootStackParamList } from '../../types';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Onboarding'>;
};

type FeatherName = React.ComponentProps<typeof Feather>['name'];

const CAPABILITIES: { icon: FeatherName; text: string }[] = [
  { icon: 'book-open', text: 'Invoices, bills and payments posted to one ledger' },
  { icon: 'package', text: 'Stock across warehouses, valued as it moves' },
  { icon: 'truck', text: 'Deliveries assigned to riders and confirmed at the door' },
];

const OnboardingScreen: React.FC<Props> = ({ navigation }) => {
  const dispatch = useAppDispatch();

  const signIn = () => {
    navigation.reset({ index: 0, routes: [{ name: ROUTES.ROLE_SELECTION as 'RoleSelection' }] });
    dispatch(setOnboardingSeen());
  };

  // Only an owner registers a business; staff and riders are added by it.
  const register = () => {
    dispatch(setRole('admin'));
    dispatch(setSelectedRole('admin'));
    navigation.reset({
      index: 1,
      routes: [
        { name: ROUTES.ROLE_SELECTION as 'RoleSelection' },
        { name: ROUTES.SIGN_UP as 'SignUp', params: { role: 'admin' } },
      ],
    });
    dispatch(setOnboardingSeen());
  };

  return (
    <AuthLayout
      overlap
      inlineActions
      header={
        <View style={styles.hero}>
          <SafeAreaView edges={['top']} style={styles.heroInner}>
            <View style={styles.brand} accessible accessibilityLabel="FinMatrix">
              <BrandMark size={30} color={AUTH.header.title} />
              <Text style={styles.brandName}>FinMatrix</Text>
            </View>
            <Text style={styles.statement} accessibilityRole="header">
              Accounting, inventory and deliveries for distribution businesses.
            </Text>
            <Text style={styles.sub}>
              Sales, purchases, stock and riders on one set of books, in your own currency.
            </Text>
          </SafeAreaView>
        </View>
      }
      footer={
        <AuthFooterBar
          primary={{ label: 'Sign in', onPress: signIn }}
          secondary={{ label: 'Register your business', onPress: register }}
        />
      }>
      <AuthCard padded={false}>
        {CAPABILITIES.map((c, i) => (
          <View key={c.text} style={[styles.row, i > 0 && styles.rowDivided]}>
            <View style={styles.rowIcon}>
              <Feather name={c.icon} size={18} color={AUTH.brand} />
            </View>
            <Text style={styles.rowText}>{c.text}</Text>
          </View>
        ))}
      </AuthCard>
    </AuthLayout>
  );
};

const { typography } = THEME;

const styles = StyleSheet.create({
  hero: {
    backgroundColor: AUTH.header.bg,
    borderBottomLeftRadius: AUTH.header.radius,
    borderBottomRightRadius: AUTH.header.radius,
    overflow: 'hidden',
  },
  heroInner: {
    width: '100%',
    maxWidth: AUTH.maxWidth,
    alignSelf: 'center',
    paddingHorizontal: AUTH.space.xl,
    paddingTop: AUTH.space.xxl,
    // The capability card rises over this edge (AuthLayout overlap).
    paddingBottom: AUTH.space.xxxl + AUTH_OVERLAP,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.sm + 2 },
  brandName: { ...typography.h3, fontFamily: AUTH.font, color: AUTH.header.title },
  statement: {
    ...typography.h1,
    fontWeight: typography.h2.fontWeight,
    fontFamily: AUTH.font,
    color: AUTH.header.title,
    marginTop: AUTH.space.xxxl,
  },
  sub: {
    ...typography.bodyMd,
    fontFamily: AUTH.font,
    color: AUTH.header.subtitle,
    marginTop: AUTH.space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: AUTH.space.md,
    paddingHorizontal: AUTH.space.lg,
    paddingVertical: AUTH.space.md + 2,
  },
  rowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AUTH.line },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: AUTH.radius.md,
    backgroundColor: AUTH.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { ...typography.bodyMd, flex: 1, fontFamily: AUTH.font, color: AUTH.ink[900] },
});

export default OnboardingScreen;
