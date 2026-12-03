// ═══════════════════════════════════════════════════════
// FinMatrix — Auth Validation Model
// ═══════════════════════════════════════════════════════

import { isValidPhone, MOBILE_MESSAGE, normalizePhone } from '../utils/phone';

/**
 * A new password: at least 8 characters with a lower-case letter, a capital
 * and a digit — the server's rule. The reset screen once had `.{8}$`, which
 * accepted EXACTLY eight, so every longer new password was refused.
 */
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export interface SignInData {
  email: string;
  password: string;
}

export interface DeliverySignInData {
  username: string;
  password: string;
}

export interface SignUpData {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export interface ValidationErrors {
  [key: string]: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─── Password Strength ───────────────────────────────
export type PasswordStrength = 'weak' | 'fair' | 'strong' | 'excellent';

// 8 is the accepted floor (matches SignupDto/ResetPasswordDto), so anything
// shorter reads as weak rather than "fair but rejected".
export const getPasswordStrength = (password: string): PasswordStrength => {
  if (password.length < 8) return 'weak';
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  const mixedCase = hasUpper && hasLower;

  if (password.length >= 12 && mixedCase && hasNumber && hasSpecial) return 'excellent';
  if (password.length >= 8 && mixedCase && hasNumber) return 'strong';
  return 'fair';
};

export const strengthConfig: Record<
  PasswordStrength,
  { color: string; label: string; width: string }
> = {
  weak: { color: '#DE350B', label: 'Weak', width: '25%' },
  fair: { color: '#FF991F', label: 'Fair', width: '50%' },
  strong: { color: '#059669', label: 'Strong', width: '75%' },
  excellent: { color: '#00875A', label: 'Excellent', width: '100%' },
};

// ─── Delivery Sign In Validation ─────────────────────
export const validateDeliverySignIn = (data: DeliverySignInData): ValidationErrors => {
  const errors: ValidationErrors = {};

  if (!data.username.trim()) {
    errors.username = 'Username or Email is required';
  }

  if (!data.password) {
    errors.password = 'Password is required';
  }

  return errors;
};

// ─── Sign In Validation ──────────────────────────────
export const validateSignIn = (data: SignInData): ValidationErrors => {
  const errors: ValidationErrors = {};

  if (!data.email.trim()) {
    errors.email = 'Email is required';
  } else if (!data.email.includes('@')) {
    // No '@' at all is a username, not a mistyped email: a staff member or
    // rider on the owner's door. Point them at theirs rather than at a format.
    errors.email =
      'The Business Portal uses an email address. Staff and riders sign in on the Staff or Delivery Portal.';
  } else if (!EMAIL_REGEX.test(data.email.trim())) {
    errors.email = 'Please enter a valid email address';
  }

  // Signing in only checks that a password was typed. The length rule is
  // for choosing a password (sign-up, reset); enforcing it here would lock out
  // an account whose password predates the rule, and tells a guesser the policy.
  if (!data.password) {
    errors.password = 'Password is required';
  }

  return errors;
};

// ─── Sign Up Validation ──────────────────────────────
export const validateSignUp = (data: SignUpData): ValidationErrors => {
  const errors: ValidationErrors = {};

  // Full Name
  if (!data.fullName.trim()) {
    errors.fullName = 'Full name is required';
  } else if (data.fullName.trim().length < 2) {
    errors.fullName = 'Name must be at least 2 characters';
  }

  // Email
  if (!data.email.trim()) {
    errors.email = 'Email is required';
  } else if (!EMAIL_REGEX.test(data.email.trim())) {
    errors.email = 'Please enter a valid email address';
  }

  // Phone — optional, but when supplied it must be a real Pakistani mobile.
  // Formatting is irrelevant: 03124890176, +923124890176, 0312-4890176 and
  // +92 312 4890176 are all accepted and normalised before submission.
  if (normalizePhone(data.phone) !== undefined && !isValidPhone(data.phone)) {
    errors.phone = MOBILE_MESSAGE;
  }

  // Password — 8 is the server's floor (SignupDto/ResetPasswordDto agree).
  if (!data.password) {
    errors.password = 'Password is required';
  } else if (data.password.length < 8) {
    errors.password = 'Password must be at least 8 characters';
  }

  // Confirm Password
  if (!data.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (data.password !== data.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  // Terms
  if (!data.acceptedTerms) {
    errors.acceptedTerms = 'Confirm that you have read the privacy policy';
  }

  return errors;
};

// ─── Forgot Password Validation ──────────────────────
export const validateForgotPassword = (email: string): ValidationErrors => {
  const errors: ValidationErrors = {};

  if (!email.trim()) {
    errors.email = 'Email is required';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = 'Please enter a valid email address';
  }

  return errors;
};
