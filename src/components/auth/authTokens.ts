// ═══════════════════════════════════════════════════════
// FinMatrix — Auth design tokens
// ═══════════════════════════════════════════════════════
// The signed-out screens (welcome, portal choice, sign-in, registration and
// the account-status screens) are laid out as an enterprise sign-in page —
// the shape QuickBooks, Xero, Microsoft and SAP use:
//
//   ┌─────────────────────────────┐
//   │ ← ▣ FinMatrix               │  slim brand bar, the app header's navy
//   ├─────────────────────────────┤
//   │ Business Portal             │  quiet label
//   │ Sign in                     │  plain title, sentence case
//   │ Use the email address …     │
//   │                             │
//   │ Email address               │  48dp fields straight on the white page
//   │ [                       ]   │
//   │ Password                    │
//   │ [                       ]   │
//   │            Forgot password? │
//   │ [        Sign in        ]   │  the button under the last field
//   │                             │
//   │ Help · Privacy · Version    │
//   └─────────────────────────────┘
//
// No floating or overlapping cards, tinted icon tiles, glowing pills, arrows
// on buttons or trust badges. Navy marks the brand bar and the one primary
// action; status colours state facts only. Long forms pin their action bar.

import { HEADER_BG, HEADER_RADIUS, THEME } from '../../theme';

const { colors } = THEME;

export const AUTH = {
  // The auth flow shares the app's typeface and palette.
  font: THEME.typography.fontFamily,

  // ── Header: the signed-in app's header, exactly (theme.ts) ──
  header: {
    bg: HEADER_BG,
    title: colors.neutral0,
    subtitle: 'rgba(255,255,255,0.68)',
    eyebrow: 'rgba(255,255,255,0.78)',
    stepOff: 'rgba(255,255,255,0.22)',
    radius: HEADER_RADIUS,
  },

  // Sign-in pages are white: the fields sit on the page.
  canvas: colors.surface,
  surface: colors.surface,
  /** Pressed rows and quiet fills. */
  sunken: colors.neutral50,

  // Text greys chosen for contrast on white: secondary text at 4.7:1, the
  // placeholder still readable. The app's textTertiary (#94A3B8) is too faint
  // for the sentences these pages are made of.
  ink: {
    900: colors.textPrimary, // headings
    700: '#334155', // body
    500: '#64748B', // secondary
    400: '#94A3B8', // placeholder / muted
  },

  line: colors.border,
  /** Field outlines: a control must be visible before it is focused. */
  lineStrong: colors.borderStrong,

  brand: colors.primary,
  brandDark: colors.primaryDark,

  // ── Status tints (facts only: an error, a warning, a success) ──
  // `info` is neutral grey: a hint is not good news, so it is not green.
  status: {
    // Text one shade darker than the accent so a sentence in it stays legible.
    success: { fg: '#166534', bg: colors.successLighter, border: colors.successLight, accent: colors.success },
    info: { fg: colors.textSecondary, bg: colors.neutral50, border: colors.border, accent: colors.textTertiary },
    warning: { fg: '#92400E', bg: colors.warningLighter, border: colors.warningLight, accent: colors.warning },
    error: { fg: '#991B1B', bg: colors.dangerLighter, border: colors.dangerLight, accent: colors.danger },
  },

  /** 4px grid. */
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 },

  /** Controls sit at 8; cards at 12 — as in the signed-in app. */
  radius: { sm: 6, md: 8, lg: 12, xl: 12, pill: 999 },

  /** One control height across the product (THEME.form.controlHeight). */
  control: { height: THEME.form.controlHeight, radius: 8 },
  button: { height: THEME.form.controlHeight, radius: 8 },

  /** The form column on a tablet or the web build. */
  maxWidth: 440,

} as const;

export type AuthTone = 'success' | 'info' | 'warning' | 'error';

/** Where the sign-in footer's links go. */
export const AUTH_LINKS = {
  help: 'mailto:support@finmatrix.pk',
  privacy: 'https://finmatrix.crontechnologies.com/privacy',
} as const;

/** Back-compat alias for screens still importing the old name. */
export const AUTH_DS = AUTH;
