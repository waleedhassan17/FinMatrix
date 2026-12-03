// ═══════════════════════════════════════════════════════
// FinMatrix — Welcome (first launch)
// ═══════════════════════════════════════════════════════
// One calm page, shown once: what FinMatrix is, in one sentence and three
// plain lines, and the two ways forward — on the same page every sign-in
// screen after it uses (brand bar, title, content, actions). It used to be four dark slides of
// invented dashboards ("Rs 2.4M revenue", made-up shop names), a different
// accent colour on each and a button that changed colour with them — the
// look of a marketing reel, not of the software a business keeps its books in.
//
// Leaving: navigate first, then mark the welcome as seen. Onboarding is a
// conditional route (BaseNavigator), so marking it seen first would remove
// this screen mid-transition.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { AuthLayout, AuthHeader, AuthFooterBar, AUTH } from '../../components/auth/AuthUI';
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
      inlineActions
      header={
        <AuthHeader
          title="Accounting, inventory and deliveries for distribution businesses."
          subtitle="Sales, purchases, stock and riders on one set of books, in your own currency."
        />
      }
      footer={
        <AuthFooterBar
          primary={{ label: 'Sign in', onPress: signIn }}
          secondary={{ label: 'Register your business', onPress: register }}
        />
      }>
      <View style={styles.list}>
        {CAPABILITIES.map((c, i) => (
          <View key={c.text} style={[styles.row, i > 0 && styles.rowDivided]}>
            <Feather name={c.icon} size={22} color={AUTH.ink[700]} style={styles.rowIcon} />
            <Text style={styles.rowText}>{c.text}</Text>
          </View>
        ))}
      </View>
    </AuthLayout>
  );
};

const { typography } = THEME;

const styles = StyleSheet.create({
  list: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: AUTH.line,
    marginBottom: AUTH.space.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: AUTH.space.lg,
    paddingVertical: AUTH.space.lg,
  },
  rowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AUTH.line },
  rowIcon: { marginTop: 1 },
  rowText: { ...typography.bodyMd, flex: 1, fontFamily: AUTH.font, color: AUTH.ink[900] },
});

export default OnboardingScreen;
