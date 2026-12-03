// ═══════════════════════════════════════════════════════
// FinMatrix — Create Account
// ═══════════════════════════════════════════════════════
// Admin signup. On success the account exists but is unverified, so the user
// is handed to the email-verification gate with their address.

import React, { useMemo, useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Linking } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import { ROUTES } from '../../../navigations-maps/Base';
import { useAppDispatch, useAppSelector } from '../../../hooks/useReduxHooks';
import { setPendingUser, selectSelectedRole } from '../authSlice';
import {
  setFullName,
  setSignUpEmail,
  setPhone,
  setSignUpPassword,
  setConfirmPassword,
  setAcceptedTerms,
  clearSignUpError,
  submitSignUpAsync,
  selectSignUpFullName,
  selectSignUpEmail,
  selectSignUpPhone,
  selectSignUpPassword,
  selectSignUpConfirmPassword,
  selectSignUpAcceptedTerms,
  selectSignUpStatus,
  selectSignUpError
} from './signUpSlice';
import { validateSignUp } from '../../../models/authModel';
import { joinPhone, splitPhone } from '../../../utils/phone';
import { countryByCode } from '../../../config/countries';
import { deviceCountryCode } from '../../../utils/deviceRegion';
import type { RootStackParamList, UserRole } from '../../../types';
import { THEME } from '../../../theme';

// Design-system tokens (see src/theme/theme.ts).
const { colors, typography } = THEME;
import {
  AuthLayout,
  AuthHeader,
  AuthFooterBar,
  AuthField,
  AuthCard,
  AuthNotice,
  AuthChecklist,
  AuthPrompt,
  AuthPhoneField,
  PasswordStrength,
  AUTH,
  AUTH_LINKS,
} from '../../../components/auth/AuthUI';

type Props = NativeStackScreenProps<RootStackParamList, 'SignUp'>;

const STRENGTH_LABELS = ['Empty', 'Weak', 'Good', 'Strong'] as const;

const SignUpScreen: React.FC<Props> = ({ navigation, route }) => {
  const dispatch = useAppDispatch();
  // Same guard as SignInScreen — never assume route.params exists (see the
  // note on RootStackParamList.SignIn).
  const selectedRole = useAppSelector(selectSelectedRole);
  const role: UserRole = route.params?.role ?? selectedRole ?? 'admin';

  const fullName = useAppSelector(selectSignUpFullName);
  const email = useAppSelector(selectSignUpEmail);
  const phone = useAppSelector(selectSignUpPhone);
  const password = useAppSelector(selectSignUpPassword);
  const confirmPassword = useAppSelector(selectSignUpConfirmPassword);
  const acceptedTerms = useAppSelector(selectSignUpAcceptedTerms);
  const status = useAppSelector(selectSignUpStatus);
  const signUpError = useAppSelector(selectSignUpError);

  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // The phone is typed as a dial code + the local number and kept in the
  // form as E.164 (what the server stores), so validation sees one shape.
  const [phoneCountry, setPhoneCountry] = useState(deviceCountryCode);
  const [phoneLocal, setPhoneLocal] = useState(
    () => splitPhone(phone, countryByCode(phoneCountry)?.dialCode ?? '+92').national,
  );
  const setPhoneParts = (country: string, local: string) => {
    setPhoneCountry(country);
    setPhoneLocal(local);
    dispatch(setPhone(joinPhone(countryByCode(country)?.dialCode ?? '+92', local) ?? ''));
    clear('phone');
  };
  const shakeAnim = useMemo(() => new Animated.Value(0), []);

  const triggerShake = useCallback(() => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim]);

  const handleSignUp = async () => {
    dispatch(clearSignUpError());
    const validationErrors = validateSignUp({
      fullName, email, phone, password, confirmPassword, acceptedTerms
    });
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      triggerShake();
      return;
    }

    try {
      const user = await dispatch(
        submitSignUpAsync({
          fullName: fullName.trim(),
          email: email.trim(),
          phone,
          password,
        }),
      ).unwrap();
      dispatch(setPendingUser(user));
      navigation.navigate(ROUTES.EMAIL_VERIFICATION as any, { email: email.trim() });
    } catch {
      /* handled by slice */
    }
  };

  const clear = (field: string) => {
    if (errors[field]) setErrors(p => ({ ...p, [field]: '' }));
  };

  // The same three rules the server enforces, shown live rather than after a
  // failed submit — and identical to the reset-password screen, since both
  // ask the user to choose a password.
  const rules = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    {
      label: 'An uppercase and a lowercase letter',
      met: /[a-z]/.test(password) && /[A-Z]/.test(password)
    },
    { label: 'At least one number', met: /\d/.test(password) },
  ];
  const score = rules.filter(r => r.met).length as 0 | 1 | 2 | 3;

  const isLoading = status === 'loading';

  return (
    <AuthLayout
      overlap
      header={
        <AuthHeader
          title="Create your account"
          subtitle="You'll set up your business next."
          onBack={() => navigation.goBack()}
        />
      }
      footer={
        <AuthFooterBar
          primary={{
            label: 'Create account',
            onPress: handleSignUp,
            loading: isLoading,
            loadingLabel: 'Creating account',
          }}
        />
      }>
      <Animated.View style={{ transform: [{ translateX: shakeAnim }] }}>
        {signUpError ? (
          <AuthNotice tone="error" title="Couldn't create your account" message={signUpError} />
        ) : null}

        <AuthCard>
          <AuthField
            label="Full name"
            value={fullName}
            onChangeText={t => {
              dispatch(setFullName(t));
              clear('fullName');
            }}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            error={errors.fullName}
          />

          <AuthField
            label="Email address"
            value={email}
            onChangeText={t => {
              dispatch(setSignUpEmail(t));
              clear('email');
            }}
            placeholder="name@company.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            error={errors.email}
          />

          <AuthPhoneField
            label="Mobile number (optional)"
            country={phoneCountry}
            onCountryChange={c => setPhoneParts(c, phoneLocal)}
            value={phoneLocal}
            onChangeText={v => setPhoneParts(phoneCountry, v)}
            error={errors.phone}
          />

          <AuthField
            label="Password"
            value={password}
            onChangeText={t => {
              dispatch(setSignUpPassword(t));
              clear('password');
            }}
            secure
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.password}
          />
          <PasswordStrength score={score} label={STRENGTH_LABELS[score]} />
          <AuthChecklist items={rules} />

          <AuthField
            label="Confirm password"
            value={confirmPassword}
            onChangeText={t => {
              dispatch(setConfirmPassword(t));
              clear('confirmPassword');
            }}
            secure
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.confirmPassword}
            onSubmitEditing={handleSignUp}
            returnKeyType="go"
          />
        </AuthCard>

        <View style={s.termsRow}>
          <Pressable
            style={s.checkHit}
            onPress={() => {
              dispatch(setAcceptedTerms(!acceptedTerms));
              clear('acceptedTerms');
            }}
            accessibilityRole="checkbox"
            accessibilityLabel="I have read the privacy policy"
            accessibilityState={{ checked: acceptedTerms }}>
            <View style={[s.checkbox, acceptedTerms && s.checkboxOn]}>
              {acceptedTerms ? <Feather name="check" size={14} color={colors.neutral0} /> : null}
            </View>
          </Pressable>
          <Text style={s.termsText}>
            I have read the{' '}
            <Text
              style={s.termsLink}
              onPress={() => Linking.openURL(AUTH_LINKS.privacy)}
              accessibilityRole="link">
              privacy policy
            </Text>
            .
          </Text>
        </View>
        {errors.acceptedTerms ? (
          <Text style={s.termsError}>{errors.acceptedTerms}</Text>
        ) : null}

        <AuthPrompt
          text="Already have an account?"
          action="Sign in"
          onPress={() => navigation.navigate(ROUTES.SIGN_IN, { role })}
          style={s.bottomRow}
        />
      </Animated.View>
    </AuthLayout>
  );
};

const s = StyleSheet.create({
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: AUTH.space.xs,
    marginLeft: -AUTH.space.md,
  },
  // 48dp touch target around a 20dp box.
  checkHit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: AUTH.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: AUTH.brand, borderColor: AUTH.brand },
  termsText: {
    ...THEME.typography.bodySm,
    flex: 1,
    fontFamily: AUTH.font,
    lineHeight: 20,
    color: AUTH.ink[700],
  },
  termsLink: { color: AUTH.brand, fontWeight: typography.labelMd.fontWeight },
  termsError: {
    ...THEME.typography.caption,
    fontFamily: AUTH.font,
    color: AUTH.status.error.fg,
    marginTop: AUTH.space.xs,
  },
  bottomRow: { marginTop: AUTH.space.xl },
});

export default SignUpScreen;
