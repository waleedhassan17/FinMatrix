// ═══════════════════════════════════════════════════════
// FinMatrix — Auth UI kit
// ═══════════════════════════════════════════════════════
// The signed-out screens, in the same frame as the signed-in app: the navy
// header, a grey canvas with white cards, and a sticky action bar. See
// authTokens.ts for the anatomy. Standard shape:
//
//   <AuthLayout
//     header={<AuthHeader title subtitle onBack />}
//     footer={<AuthFooterBar primary={{...}} secondary={{...}} />}
//   >
//     ...fields
//   </AuthLayout>
//
// AuthLayout keeps the header at the top and the action bar at the bottom, and
// scrolls only the page between them — the primary action stays in reach on
// long forms. The Help · Privacy · Version line closes every page.

import React, { createContext, useContext, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TextInput,
  Pressable,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StatusBar,
  type StyleProp,
  type ViewStyle,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import appConfig from '../../../app.json';
import { AUTH, AUTH_LINKS, type AuthTone } from './authTokens';
import { THEME } from '../../theme';
import BrandMark from '../../Custom-Components/BrandMark';
import { COUNTRIES } from '../../config/countries';

const { typography } = THEME;

export { AUTH, AUTH_DS, AUTH_LINKS, type AuthTone } from './authTokens';

type FeatherName = React.ComponentProps<typeof Feather>['name'];

/** The build's version (app.json, which the native build takes it from), for the footer line. */
export const APP_VERSION: string = appConfig.expo?.version ?? '1.0.0';

// ───────────────────────────────────────────────
// Layout — header, scrolling page, actions
// ───────────────────────────────────────────────

/** How far the first card rises over the header's bottom edge. */
export const AUTH_OVERLAP = 40;

/** What AuthLayout tells the header and the action bar it contains. */
const LayoutContext = createContext<{ overlap: boolean; inline: boolean }>({
  overlap: false,
  inline: false,
});

export const AuthLayout: React.FC<{
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  scrollRef?: React.RefObject<ScrollView | null>;
  contentStyle?: StyleProp<ViewStyle>;
  /** Pull-to-refresh. Passed through so screens never nest a second
   *  ScrollView inside this one. */
  refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'];
  /** The Help · Privacy · Version line at the end of the page. */
  legal?: boolean;
  /**
   * The first card rises over the header's bottom edge, so the header and the
   * form read as one unit. Only for pages that open with a card: text would
   * land on the navy.
   */
  overlap?: boolean;
  /**
   * The actions follow the content instead of being pinned to the bottom. For
   * short pages — sign-in, reset, status — where a pinned bar leaves the
   * button a screen's height away from the field it submits. Long forms keep
   * the pinned bar, as every long form in the app does.
   */
  inlineActions?: boolean;
}> = ({
  header,
  footer,
  children,
  scrollRef,
  contentStyle,
  refreshControl,
  legal = true,
  overlap = false,
  inlineActions = false,
}) => (
  <LayoutContext.Provider value={{ overlap, inline: false }}>
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor={AUTH.header.bg} />
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {header}
        <ScrollView
          ref={scrollRef}
          style={[s.flex, overlap && s.scrollOverlap]}
          contentContainerStyle={[s.body, overlap && s.bodyOverlap, contentStyle]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled">
          <View style={s.column}>{children}</View>
          {inlineActions && footer ? (
            <LayoutContext.Provider value={{ overlap, inline: true }}>
              <View style={s.column}>{footer}</View>
            </LayoutContext.Provider>
          ) : null}
          {legal ? <AuthLegal style={s.legalInPage} /> : null}
        </ScrollView>
        {!inlineActions ? footer : null}
      </KeyboardAvoidingView>
    </View>
  </LayoutContext.Provider>
);

// ───────────────────────────────────────────────
// Top bar + page title
// ───────────────────────────────────────────────

export const AuthHeader: React.FC<{
  title: string;
  subtitle?: string;
  /**
   * Where the user is — "Business Portal", "Free trial". A quiet line above
   * the title in sentence case: it orients, it is not a status badge.
   */
  pill?: string;
  onBack?: () => void;
  /** A thin progress bar and "Step 2 of 3". */
  step?: { current: number; total: number };
  /** Hide the logo (screens deep in a flow may). */
  brand?: boolean;
}> = ({ title, subtitle, pill, onBack, step, brand = true }) => {
  const { overlap } = useContext(LayoutContext);
  return (
  <View style={[s.header, overlap && s.headerOverlap]}>
    <SafeAreaView edges={['top']} style={s.headerInner}>
      <View style={s.column}>
        <View style={s.topBar}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              style={({ pressed }) => [s.backBtn, pressed && s.pressed]}>
              <Feather name="arrow-left" size={24} color={AUTH.header.title} />
            </Pressable>
          ) : null}
          {brand ? (
            <View style={s.brand} accessible accessibilityLabel="FinMatrix">
              <BrandMark size={24} color={AUTH.header.title} />
              <Text style={s.brandName}>FinMatrix</Text>
            </View>
          ) : null}
        </View>

        {pill ? <Text style={s.eyebrow}>{pill}</Text> : null}
        <Text style={[s.title, !pill && s.titleAlone]} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}

        {step ? (
          <View style={s.stepRow} accessible accessibilityLabel={`Step ${step.current} of ${step.total}`}>
            <View style={s.stepSegs}>
              {Array.from({ length: step.total }, (_, i) => (
                <View key={i} style={[s.stepSeg, i < step.current && s.stepSegOn]} />
              ))}
            </View>
            <Text style={s.stepLabel}>
              Step {step.current} of {step.total}
            </Text>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  </View>
  );
};

// ───────────────────────────────────────────────
// Actions — a button, and the bar that lays them out
// ───────────────────────────────────────────────

export interface FooterAction {
  label: string;
  onPress: () => void;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
}

/**
 * THE sign-in button: navy primary, or a white secondary with a hairline. One
 * height (48dp) and radius (8) — the app's button system.
 */
export const AuthButton: React.FC<
  FooterAction & { variant?: 'primary' | 'secondary'; style?: StyleProp<ViewStyle>; testID?: string }
> = ({ label, onPress, loading, loadingLabel, disabled, variant = 'primary', style, testID }) => {
  const primary = variant === 'primary';
  const off = !!disabled || !!loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: !!loading }}
      style={({ pressed }) => [
        primary ? s.primaryBtn : s.secondaryBtn,
        pressed && (primary ? s.primaryBtnPressed : s.secondaryBtnPressed),
        off && s.btnDisabled,
        style,
      ]}>
      {loading ? (
        <>
          <ActivityIndicator size="small" color={primary ? THEME.colors.neutral0 : AUTH.brand} />
          {loadingLabel ? (
            <Text style={primary ? s.primaryLabel : s.secondaryLabel}>{loadingLabel}</Text>
          ) : null}
        </>
      ) : (
        <Text style={primary ? s.primaryLabel : s.secondaryLabel} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
};

export const AuthFooterBar: React.FC<{
  /** Omit on a screen whose body holds its actions (e.g. tap-to-open rows). */
  primary?: FooterAction;
  secondary?: { label: string; onPress: () => void; disabled?: boolean };
  /** "New to FinMatrix? Register your business" — the way into the other path. */
  prompt?: AuthPromptProps;
  /** A short line under the actions, e.g. "We'll email you a code". */
  note?: string;
  /** Kept for older call sites; buttons never carry an arrow now. */
  noArrow?: boolean;
}> = ({ primary, secondary, prompt, note }) => {
  // Inside the page (AuthLayout inlineActions) the actions sit under the
  // content; otherwise they are pinned in a bar at the bottom.
  const { inline } = useContext(LayoutContext);
  const body = (
    <View style={s.column}>
      {primary ? <AuthButton {...primary} /> : null}
      {secondary ? <AuthButton {...secondary} variant="secondary" style={s.secondaryGap} /> : null}
      {prompt ? <AuthPrompt {...prompt} style={s.footerPrompt} /> : null}
      {note ? <Text style={s.footerNote}>{note}</Text> : null}
    </View>
  );
  return inline ? (
    <View style={s.footerInline}>{body}</View>
  ) : (
    <SafeAreaView edges={['bottom']} style={s.footer}>
      {body}
    </SafeAreaView>
  );
};

// ───────────────────────────────────────────────
// Prompt — "New to FinMatrix? Register your business"
// ───────────────────────────────────────────────

export interface AuthPromptProps {
  text: string;
  action: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export const AuthPrompt: React.FC<AuthPromptProps> = ({ text, action, onPress, style }) => (
  <View style={[s.prompt, style]}>
    <Text style={s.promptText}>{text} </Text>
    <Pressable onPress={onPress} accessibilityRole="link" style={s.promptHit}>
      <Text style={s.promptLink}>{action}</Text>
    </Pressable>
  </View>
);

// ───────────────────────────────────────────────
// Help · Privacy · Version
// ───────────────────────────────────────────────

export const AuthLegal: React.FC<{ style?: StyleProp<ViewStyle> }> = ({ style }) => (
  <View style={[s.legal, style]}>
    <Pressable
      onPress={() => Linking.openURL(AUTH_LINKS.help)}
      accessibilityRole="link"
      accessibilityHint="Emails FinMatrix support"
      style={s.legalHit}>
      <Text style={s.legalLink}>Help</Text>
    </Pressable>
    <Text style={s.legalDot}>·</Text>
    <Pressable
      onPress={() => Linking.openURL(AUTH_LINKS.privacy)}
      accessibilityRole="link"
      accessibilityHint="Opens the privacy policy"
      style={s.legalHit}>
      <Text style={s.legalLink}>Privacy</Text>
    </Pressable>
    <Text style={s.legalDot}>·</Text>
    <Text style={s.legalText}>Version {APP_VERSION}</Text>
  </View>
);

// ───────────────────────────────────────────────
// Building blocks
// ───────────────────────────────────────────────

/**
 * Retired: a tinted icon tile was decoration, not information. Kept so older
 * call sites compile; renders nothing.
 */
export const AuthIconTile: React.FC<{
  icon: FeatherName;
  tone?: AuthTone | 'brand';
  style?: StyleProp<ViewStyle>;
}> = () => null;

/** A white card on the grey canvas — one group of related content. */
export const AuthCard: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}> = ({ children, style, padded = true }) => (
  <View style={[s.card, padded && s.cardPadded, style]}>{children}</View>
);

export const AuthLabel: React.FC<{ children: string; style?: StyleProp<ViewStyle> }> = ({
  children,
  style,
}) => <Text style={[s.label, style as never]}>{children}</Text>;

/** A section heading inside a form: sentence case, no rule, no capitals. */
export const AuthSectionLabel: React.FC<{ children: string; rule?: boolean }> = ({ children }) => (
  <Text style={s.sectionLabel} accessibilityRole="header">
    {children}
  </Text>
);

export interface AuthFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  /** Password field: renders the Show/Hide control. */
  secure?: boolean;
  right?: React.ReactNode;
  /** Something fixed before the text, e.g. a dial code. */
  left?: React.ReactNode;
}

export const AuthField: React.FC<AuthFieldProps> = ({
  label,
  error,
  hint,
  secure = false,
  right,
  left,
  style,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);

  return (
    <View style={s.field}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={[s.inputWrap, focused && s.inputWrapFocus, !!error && s.inputWrapError]}>
        {left}
        <TextInput
          style={[s.input, style]}
          placeholderTextColor={AUTH.ink[400]}
          onFocus={e => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          secureTextEntry={secure && !reveal}
          accessibilityLabel={label}
          {...rest}
        />
        {secure ? (
          <Pressable
            onPress={() => setReveal(v => !v)}
            accessibilityRole="button"
            accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
            style={s.showBtn}>
            <Text style={s.showBtnText}>{reveal ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : (
          right
        )}
      </View>
      {error ? (
        <Text style={s.fieldError}>{error}</Text>
      ) : hint ? (
        <Text style={s.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  );
};

export interface AuthSelectOption {
  label: string;
  value: string;
  /** A second, quieter column: a dial code, a currency code. */
  detail?: string;
}

/**
 * A picker styled exactly like AuthField. Opens a sheet of options; long lists
 * (countries, currencies, time zones) pass `searchable` for a filter box.
 */
export const AuthSelect: React.FC<{
  label?: string;
  value: string;
  options: AuthSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  searchable?: boolean;
  /** What the closed control shows, when it differs from the option label. */
  display?: string;
  /** Renders the control without the label/margins, e.g. inside a field. */
  compact?: boolean;
  testID?: string;
}> = ({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  error,
  hint,
  searchable = false,
  display,
  compact = false,
  testID,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = options.find(o => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      o => o.label.toLowerCase().includes(q) || (o.detail ?? '').toLowerCase().includes(q),
    );
  }, [options, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const control = (
    <Pressable
      onPress={() => setOpen(true)}
      accessibilityRole="button"
      accessibilityLabel={label ? `${label}: ${current?.label ?? placeholder}` : current?.label ?? placeholder}
      testID={testID}
      style={compact ? s.selectCompact : [s.inputWrap, !!error && s.inputWrapError]}>
      <Text
        style={[compact ? s.selectCompactValue : s.selectValue, !current && s.selectPlaceholder]}
        numberOfLines={1}>
        {display ?? current?.label ?? placeholder}
      </Text>
      <Feather name="chevron-down" size={18} color={AUTH.ink[500]} />
    </Pressable>
  );

  const sheet = (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={s.sheetBackdrop} onPress={close}>
        <Pressable style={s.sheet} onPress={e => e.stopPropagation()}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>{label ?? placeholder}</Text>
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={s.sheetClose}>
              <Feather name="x" size={20} color={AUTH.ink[700]} />
            </Pressable>
          </View>
          {searchable ? (
            <View style={s.sheetSearch}>
              <Feather name="search" size={16} color={AUTH.ink[500]} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search"
                placeholderTextColor={AUTH.ink[400]}
                style={s.sheetSearchInput}
                autoCorrect={false}
                autoCapitalize="none"
                accessibilityLabel={`Search ${label ?? 'options'}`}
              />
            </View>
          ) : null}
          <FlatList
            data={filtered}
            keyExtractor={o => o.value}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            style={s.sheetList}
            ItemSeparatorComponent={() => <View style={s.sheetDivider} />}
            ListEmptyComponent={<Text style={s.sheetEmpty}>No matches</Text>}
            renderItem={({ item: o }) => {
              const on = o.value === value;
              return (
                <Pressable
                  onPress={() => {
                    onChange(o.value);
                    close();
                  }}
                  style={({ pressed }) => [s.sheetRow, pressed && s.sheetRowPressed]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}>
                  <Text style={[s.sheetRowText, on && s.sheetRowTextOn]} numberOfLines={1}>
                    {o.label}
                  </Text>
                  {o.detail ? <Text style={s.sheetRowDetail}>{o.detail}</Text> : null}
                  {on ? <Feather name="check" size={18} color={AUTH.brand} /> : null}
                </Pressable>
              );
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );

  if (compact) {
    return (
      <>
        {control}
        {sheet}
      </>
    );
  }

  return (
    <View style={s.field}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      {control}
      {error ? (
        <Text style={s.fieldError}>{error}</Text>
      ) : hint ? (
        <Text style={s.fieldHint}>{hint}</Text>
      ) : null}
      {sheet}
    </View>
  );
};

const DIAL_OPTIONS: AuthSelectOption[] = COUNTRIES.map(c => ({
  label: c.name,
  value: c.code,
  detail: c.dialCode,
}));

/**
 * A phone number from any country: the dial code (picked by country, since
 * several share one) and the number as it is written locally. The form joins
 * them into E.164 with utils/phone.ts joinPhone.
 */
export const AuthPhoneField: React.FC<
  Omit<AuthFieldProps, 'left' | 'value' | 'onChangeText'> & {
    /** ISO country whose dial code is shown. */
    country: string;
    onCountryChange: (code: string) => void;
    value: string;
    onChangeText: (national: string) => void;
  }
> = ({ country, onCountryChange, ...field }) => {
  const dial = COUNTRIES.find(c => c.code === country)?.dialCode ?? '+';
  return (
    <AuthField
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      {...field}
      left={
        <View style={s.dialWrap}>
          <AuthSelect
            compact
            label="Country code"
            value={country}
            options={DIAL_OPTIONS}
            onChange={onCountryChange}
            display={dial}
            searchable
          />
        </View>
      }
    />
  );
};

/** A notice: what happened, and the one thing to do about it. */
export const AuthNotice: React.FC<{
  tone?: AuthTone;
  message: string;
  title?: string;
  /** The one thing to do about it, e.g. "Go to Staff sign-in". */
  action?: { label: string; onPress: () => void };
  /** Overrides the tone's icon when the tone's default would mislead. */
  icon?: FeatherName;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}> = ({ tone = 'info', message, title, action, icon: iconOverride, onDismiss, style }) => {
  const t = AUTH.status[tone];
  const icon: FeatherName =
    iconOverride ??
    (tone === 'error'
      ? 'alert-circle'
      : tone === 'warning'
        ? 'alert-triangle'
        : tone === 'success'
          ? 'check-circle'
          : 'info');
  return (
    <View
      style={[s.notice, { backgroundColor: t.bg, borderColor: t.border }, style]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert">
      <Feather name={icon} size={16} color={t.accent} style={s.noticeIcon} />
      <View style={s.noticeBody}>
        {title ? <Text style={[s.noticeTitle, { color: t.fg }]}>{title}</Text> : null}
        <Text style={[s.noticeText, { color: t.fg }]}>{message}</Text>
        {action ? (
          <Pressable
            onPress={action.onPress}
            accessibilityRole="button"
            style={({ pressed }) => [s.noticeAction, pressed && s.pressed]}>
            <Text style={s.noticeActionText}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable onPress={onDismiss} accessibilityLabel="Dismiss" style={s.noticeClose}>
          <Feather name="x" size={16} color={t.fg} />
        </Pressable>
      ) : null}
    </View>
  );
};

/** A quiet line of help under a form, e.g. "Codes expire after 10 minutes". */
export const AuthHelpCard: React.FC<{ message: string }> = ({ message }) => (
  <Text style={s.helpText}>{message}</Text>
);

/** Requirement checklist — each rule ticks as it is met. */
export const AuthChecklist: React.FC<{
  items: { label: string; met: boolean }[];
}> = ({ items }) => (
  <View style={s.checklist}>
    {items.map(it => (
      <View key={it.label} style={s.checkRow} accessible accessibilityLabel={`${it.label}${it.met ? ', done' : ''}`}>
        <Feather
          name={it.met ? 'check' : 'minus'}
          size={14}
          color={it.met ? THEME.colors.success : AUTH.ink[400]}
        />
        <Text style={[s.checkLabel, it.met && s.checkLabelOn]}>{it.label}</Text>
      </View>
    ))}
  </View>
);

/** Numbered "what happens next" list. */
export const AuthSteps: React.FC<{ items: string[] }> = ({ items }) => (
  <View style={s.list}>
    {items.map((label, i) => (
      <View key={label} style={[s.listRow, i > 0 && s.listRowDivided]}>
        <Text style={s.stepNum}>{i + 1}.</Text>
        <Text style={s.listText}>{label}</Text>
      </View>
    ))}
  </View>
);

/** Where an application stands: what is done, what is still to come. */
export const AuthTimeline: React.FC<{
  items: { title: string; detail?: string; done?: boolean }[];
}> = ({ items }) => (
  <View style={s.list}>
    {items.map((it, i) => (
      <View key={it.title} style={[s.listRow, i > 0 && s.listRowDivided]}>
        <Feather
          name={it.done ? 'check-circle' : 'circle'}
          size={16}
          color={it.done ? THEME.colors.success : AUTH.ink[400]}
          style={s.tlIcon}
        />
        <View style={s.tlBody}>
          <Text style={[s.tlTitle, !it.done && s.tlTitleMuted]}>{it.title}</Text>
          {it.detail ? <Text style={s.tlDetail}>{it.detail}</Text> : null}
        </View>
      </View>
    ))}
  </View>
);

/** What something includes, as one plain sentence rather than a row of chips. */
export const AuthChips: React.FC<{ items: string[] }> = ({ items }) => (
  <Text style={s.helpText}>Includes {items.join(', ').replace(/, ([^,]*)$/, ' and $1')}.</Text>
);

/** A status, stated: "Under review", "Rejected". Sentence case, no dot. */
export const StatusPill: React.FC<{ label: string; tone?: AuthTone }> = ({
  label,
  tone = 'warning',
}) => {
  const t = AUTH.status[tone];
  return (
    <View style={[s.statusBadge, { backgroundColor: t.bg }]}>
      <Text style={[s.statusText, { color: t.fg }]}>{label}</Text>
    </View>
  );
};

/**
 * An option: a radio to pick one of several before a Continue button, or —
 * with `trailing="chevron"` — a row that opens on tap.
 */
export const AuthOptionCard: React.FC<{
  title: string;
  tagline?: string;
  icon?: FeatherName;
  badge?: string;
  features?: string[];
  /** One line under the text, e.g. which credential this door takes. */
  footnote?: { icon: FeatherName; text: string };
  selected?: boolean;
  /** Renders the trailing control. False for a plain card. */
  selectable?: boolean;
  /** 'radio' picks; 'chevron' navigates on press. */
  trailing?: 'radio' | 'chevron';
  /** Read by screen readers after the title, e.g. "Opens sign-in". */
  accessibilityHint?: string;
  /**
   * Omit to render a non-interactive card. Use that when a separate primary
   * button already performs the action.
   */
  onPress?: () => void;
  testID?: string;
}> = ({
  title,
  tagline,
  icon,
  badge,
  features,
  footnote,
  selected = false,
  selectable = true,
  trailing = 'radio',
  accessibilityHint,
  onPress,
  testID,
}) => {
  const isDoor = trailing === 'chevron';
  const Body = (
    <>
      <View style={s.optionHead}>
        {icon ? (
          <View style={s.optionIcon}>
            <Feather name={icon} size={18} color={AUTH.brand} />
          </View>
        ) : null}
        <View style={s.optionHeadText}>
          <View style={s.optionTitleRow}>
            <Text style={s.optionTitle}>{title}</Text>
            {badge ? <Text style={s.optionBadge}>{badge}</Text> : null}
          </View>
          {tagline ? <Text style={s.optionTagline}>{tagline}</Text> : null}
          {footnote ? <Text style={s.optionFootnote}>{footnote.text}</Text> : null}
        </View>
        {selectable && isDoor ? (
          <Feather name="chevron-right" size={20} color={AUTH.ink[400]} style={s.optionChevron} />
        ) : selectable ? (
          <View style={[s.radio, selected && s.radioOn]}>
            {selected ? <View style={s.radioInner} /> : null}
          </View>
        ) : null}
      </View>

      {features?.length ? (
        <View style={s.optionFeatures}>
          {features.map(f => (
            <View key={f} style={s.optionFeatureRow}>
              <Feather name="check" size={14} color={AUTH.ink[500]} style={s.optionFeatureIcon} />
              <Text style={s.optionFeatureText}>{f}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={[s.option, selected && s.optionSelected]} testID={testID}>
        {Body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole={isDoor ? 'button' : 'radio'}
      accessibilityLabel={tagline ? `${title}. ${tagline}` : title}
      accessibilityHint={accessibilityHint}
      accessibilityState={isDoor ? undefined : { selected, checked: selected }}
      style={({ pressed }) => [s.option, selected && s.optionSelected, pressed && s.optionPressed]}>
      {Body}
    </Pressable>
  );
};

export interface AuthLinkRow {
  key: string;
  title: string;
  description?: string;
  /** A quieter last line, e.g. which credential this door takes. */
  note?: string;
  icon?: FeatherName;
  onPress: () => void;
  accessibilityHint?: string;
  testID?: string;
}

/**
 * Rows that each open something, on one surface divided by hairlines — the
 * portal list. One bordered group rather than a stack of boxed cards.
 */
export const AuthLinkList: React.FC<{ rows: AuthLinkRow[]; style?: StyleProp<ViewStyle> }> = ({
  rows,
  style,
}) => (
  <View style={[s.linkList, style]}>
    {rows.map((r, i) => (
      <Pressable
        key={r.key}
        onPress={r.onPress}
        testID={r.testID}
        accessibilityRole="button"
        accessibilityLabel={r.description ? `${r.title}. ${r.description}` : r.title}
        accessibilityHint={r.accessibilityHint}
        style={({ pressed }) => [s.linkRow, i > 0 && s.linkRowDivided, pressed && s.linkRowPressed]}>
        {r.icon ? (
          <View style={s.linkIcon}>
            <Feather name={r.icon} size={18} color={AUTH.brand} />
          </View>
        ) : null}
        <View style={s.linkText}>
          <Text style={s.linkTitle}>{r.title}</Text>
          {r.description ? <Text style={s.linkDescription}>{r.description}</Text> : null}
          {r.note ? <Text style={s.linkNote}>{r.note}</Text> : null}
        </View>
        <Feather name="chevron-right" size={20} color={AUTH.ink[400]} />
      </Pressable>
    ))}
  </View>
);

/** Password strength, in words. The rules themselves are an AuthChecklist. */
export const PasswordStrength: React.FC<{
  score: 0 | 1 | 2 | 3;
  label: string;
  color?: string;
}> = ({ score, label }) =>
  score > 0 ? (
    <Text style={s.strength}>
      Password strength: <Text style={s.strengthValue}>{label}</Text>
    </Text>
  ) : null;

// ───────────────────────────────────────────────
// OtpInput — six boxes over one input
// ───────────────────────────────────────────────
// One hidden TextInput spans the row so a pasted or SMS-autofilled code
// arrives in a single onChangeText.

export const OtpInput: React.FC<{
  value: string;
  onChange: (digits: string) => void;
  length?: number;
  autoFocus?: boolean;
  error?: boolean;
  onComplete?: (digits: string) => void;
  style?: StyleProp<ViewStyle>;
}> = ({ value, onChange, length = 6, autoFocus, error, onComplete, style }) => {
  const ref = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, length - 1);

  return (
    <Pressable onPress={() => ref.current?.focus()} style={[s.otpRow, style]} accessibilityRole="none">
      {Array.from({ length }, (_, i) => {
        const ch = value[i] ?? '';
        const on = focused && i === active;
        return (
          <View key={i} style={[s.otpBox, on && s.otpBoxActive, error && s.otpBoxError]}>
            <Text style={s.otpDigit}>{ch}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={t => {
          const d = t.replace(/\D/g, '').slice(0, length);
          onChange(d);
          if (d.length === length) onComplete?.(d);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.otpHidden}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={length}
        autoFocus={autoFocus}
        caretHidden
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        importantForAutofill="yes"
        accessibilityLabel={`${length}-digit code`}
      />
    </Pressable>
  );
};

// ───────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: AUTH.canvas },
  flex: { flex: 1 },
  body: {
    flexGrow: 1,
    paddingTop: AUTH.space.xl,
    paddingBottom: AUTH.space.lg,
    paddingHorizontal: AUTH.space.lg,
  },
  column: { width: '100%', maxWidth: AUTH.maxWidth, alignSelf: 'center' },
  pressed: { opacity: 0.6 },

  // ── Header (the signed-in app's: navy, 26pt corner) ──
  header: {
    backgroundColor: AUTH.header.bg,
    borderBottomLeftRadius: AUTH.header.radius,
    borderBottomRightRadius: AUTH.header.radius,
    overflow: 'hidden',
  },
  headerInner: {
    paddingHorizontal: AUTH.space.xl,
    paddingBottom: AUTH.space.xxl,
  },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.md, minHeight: 56 },
  backBtn: {
    width: 40,
    height: 40,
    marginLeft: -AUTH.space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.sm },
  brandName: { ...typography.h4, fontFamily: AUTH.font, color: AUTH.header.title },
  eyebrow: {
    ...typography.labelMd,
    fontFamily: AUTH.font,
    color: AUTH.header.eyebrow,
    marginTop: AUTH.space.xl,
  },
  title: {
    ...typography.h1,
    fontWeight: typography.displaySm.fontWeight,
    fontFamily: AUTH.font,
    color: AUTH.header.title,
    marginTop: AUTH.space.xs,
  },
  titleAlone: { marginTop: AUTH.space.xl },
  subtitle: {
    ...typography.bodyMd,
    fontFamily: AUTH.font,
    color: AUTH.header.subtitle,
    marginTop: AUTH.space.sm,
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.md, marginTop: AUTH.space.lg },
  stepSegs: { flexDirection: 'row', gap: AUTH.space.xs + 2, flex: 1 },
  stepSeg: { flex: 1, height: 3, borderRadius: 2, backgroundColor: AUTH.header.stepOff },
  stepSegOn: { backgroundColor: AUTH.header.title },
  stepLabel: { ...typography.labelSm, fontFamily: AUTH.font, color: AUTH.header.eyebrow },

  // ── Overlap: the first card over the header's edge ──
  headerOverlap: { paddingBottom: AUTH_OVERLAP },
  scrollOverlap: { marginTop: -AUTH_OVERLAP },
  bodyOverlap: { paddingTop: 0 },

  // ── Action bar ──
  footer: {
    backgroundColor: AUTH.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AUTH.line,
    paddingHorizontal: AUTH.space.xl,
    paddingTop: AUTH.space.md,
    paddingBottom: AUTH.space.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: AUTH.space.sm,
    height: AUTH.button.height,
    borderRadius: AUTH.button.radius,
    backgroundColor: AUTH.brand,
    paddingHorizontal: AUTH.space.xl,
  },
  primaryBtnPressed: { backgroundColor: AUTH.brandDark },
  btnDisabled: { opacity: 0.5 },
  primaryLabel: { ...typography.labelLg, fontFamily: AUTH.font, color: THEME.colors.neutral0 },
  secondaryBtn: {
    flexDirection: 'row',
    gap: AUTH.space.sm,
    height: AUTH.button.height,
    borderRadius: AUTH.button.radius,
    borderWidth: 1,
    borderColor: AUTH.lineStrong,
    backgroundColor: AUTH.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryGap: { marginTop: AUTH.space.sm },
  footerInline: { paddingTop: AUTH.space.xs },
  secondaryBtnPressed: { backgroundColor: AUTH.sunken },
  secondaryLabel: { ...typography.labelLg, fontFamily: AUTH.font, color: AUTH.brand },
  secondaryLabelDisabled: { color: AUTH.ink[400] },
  footerPrompt: { marginTop: AUTH.space.xs },
  footerNote: {
    ...typography.caption,
    fontFamily: AUTH.font,
    color: AUTH.ink[500],
    textAlign: 'center',
    marginTop: AUTH.space.sm,
  },

  // ── Prompt ──
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  promptText: { ...typography.bodySm, fontFamily: AUTH.font, color: AUTH.ink[500] },
  promptHit: { minHeight: 44, justifyContent: 'center' },
  promptLink: { ...typography.labelMd, fontFamily: AUTH.font, color: AUTH.brand },

  // ── Legal line ──
  legal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: AUTH.space.xs,
  },
  legalInPage: { marginTop: 'auto', paddingTop: AUTH.space.xl },
  legalHit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: AUTH.space.xs },
  legalLink: { ...typography.caption, fontFamily: AUTH.font, color: AUTH.ink[700] },
  legalDot: { ...typography.caption, color: AUTH.ink[400] },
  legalText: { ...typography.caption, fontFamily: AUTH.font, color: AUTH.ink[500], paddingHorizontal: AUTH.space.xs },

  // ── Cards + fields ──
  card: {
    backgroundColor: AUTH.surface,
    borderRadius: AUTH.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AUTH.line,
    marginBottom: AUTH.space.lg,
    ...AUTH.cardShadow,
  },
  cardPadded: { padding: AUTH.space.lg, paddingBottom: AUTH.space.xs },
  label: {
    ...typography.labelMd,
    fontFamily: AUTH.font,
    color: AUTH.ink[700],
    marginBottom: AUTH.space.xs + 2,
  },
  sectionLabel: {
    ...typography.h5,
    fontFamily: AUTH.font,
    color: AUTH.ink[700],
    marginTop: AUTH.space.sm,
    marginBottom: AUTH.space.sm,
    marginLeft: AUTH.space.xs,
  },
  field: { marginBottom: AUTH.space.lg },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: AUTH.space.sm,
    minHeight: AUTH.control.height,
    paddingHorizontal: AUTH.space.md,
    borderRadius: AUTH.control.radius,
    borderWidth: 1,
    borderColor: AUTH.lineStrong,
    backgroundColor: AUTH.surface,
  },
  inputWrapFocus: { borderColor: AUTH.brand, borderWidth: 2, paddingHorizontal: AUTH.space.md - 1 },
  inputWrapError: { borderColor: AUTH.status.error.accent },
  input: {
    ...typography.bodyMd,
    flex: 1,
    fontFamily: AUTH.font,
    color: AUTH.ink[900],
    paddingVertical: AUTH.space.sm,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null),
  },
  showBtn: { minHeight: 44, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  showBtnText: { ...typography.labelMd, fontFamily: AUTH.font, color: AUTH.brand },
  dialWrap: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: AUTH.line,
    marginLeft: -AUTH.space.xs,
    paddingRight: AUTH.space.xs,
  },
  selectValue: {
    ...typography.bodyMd,
    flex: 1,
    fontFamily: AUTH.font,
    color: AUTH.ink[900],
    paddingVertical: AUTH.space.sm,
  },
  selectPlaceholder: { color: AUTH.ink[400] },
  selectCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 44,
    paddingHorizontal: AUTH.space.xs,
  },
  selectCompactValue: { ...typography.bodyMd, fontFamily: AUTH.font, color: AUTH.ink[900] },
  fieldError: {
    ...typography.caption,
    fontFamily: AUTH.font,
    color: AUTH.status.error.fg,
    marginTop: AUTH.space.xs + 2,
  },
  fieldHint: {
    ...typography.caption,
    fontFamily: AUTH.font,
    color: AUTH.ink[500],
    marginTop: AUTH.space.xs + 2,
  },

  // ── Picker sheet ──
  sheetBackdrop: {
    flex: 1,
    backgroundColor: THEME.colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: AUTH.surface,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    paddingBottom: AUTH.space.xxl,
    maxHeight: '80%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: AUTH.space.xl,
    paddingRight: AUTH.space.sm,
    minHeight: 56,
  },
  sheetTitle: { ...typography.h4, fontFamily: AUTH.font, color: AUTH.ink[900] },
  sheetClose: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  sheetSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: AUTH.space.sm,
    marginHorizontal: AUTH.space.xl,
    marginBottom: AUTH.space.sm,
    paddingHorizontal: AUTH.space.md,
    minHeight: AUTH.control.height,
    borderRadius: AUTH.control.radius,
    borderWidth: 1,
    borderColor: AUTH.lineStrong,
  },
  sheetSearchInput: {
    ...typography.bodyMd,
    flex: 1,
    fontFamily: AUTH.font,
    color: AUTH.ink[900],
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null),
  },
  sheetList: { flexGrow: 0 },
  sheetDivider: { height: StyleSheet.hairlineWidth, backgroundColor: AUTH.line, marginLeft: AUTH.space.xl },
  sheetEmpty: {
    ...typography.bodySm,
    fontFamily: AUTH.font,
    color: AUTH.ink[500],
    padding: AUTH.space.xl,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: AUTH.space.md,
    minHeight: 48,
    paddingHorizontal: AUTH.space.xl,
  },
  sheetRowPressed: { backgroundColor: AUTH.sunken },
  sheetRowText: { ...typography.bodyMd, flex: 1, fontFamily: AUTH.font, color: AUTH.ink[900] },
  sheetRowTextOn: { fontWeight: typography.labelLg.fontWeight },
  sheetRowDetail: { ...typography.bodySm, fontFamily: AUTH.font, color: AUTH.ink[500] },

  // ── Notices ──
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: AUTH.space.md,
    borderRadius: AUTH.radius.md,
    borderWidth: 1,
    padding: AUTH.space.md,
    marginBottom: AUTH.space.lg,
  },
  noticeIcon: { marginTop: 2 },
  noticeBody: { flex: 1, gap: 2 },
  noticeTitle: { ...typography.h5, fontFamily: AUTH.font },
  noticeText: { ...typography.bodySm, fontFamily: AUTH.font, lineHeight: 20 },
  noticeAction: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
  noticeActionText: { ...typography.labelMd, fontFamily: AUTH.font, color: AUTH.brand },
  noticeClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginRight: -6 },
  helpText: {
    ...typography.bodySm,
    fontFamily: AUTH.font,
    lineHeight: 20,
    color: AUTH.ink[500],
    marginBottom: AUTH.space.md,
    marginHorizontal: AUTH.space.xs,
  },

  // ── Checklist ──
  checklist: { gap: AUTH.space.xs + 2, marginTop: -AUTH.space.xs, marginBottom: AUTH.space.lg },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.sm },
  checkLabel: { ...typography.bodySm, fontFamily: AUTH.font, color: AUTH.ink[500] },
  checkLabelOn: { color: AUTH.ink[700] },

  // ── Lists (steps, timeline) ──
  list: {
    backgroundColor: AUTH.surface,
    borderRadius: AUTH.radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AUTH.line,
    paddingHorizontal: AUTH.space.lg,
    marginBottom: AUTH.space.lg,
    ...AUTH.cardShadow,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: AUTH.space.md,
    paddingVertical: AUTH.space.md + 2,
  },
  listRowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AUTH.line },
  stepNum: { ...typography.labelMd, fontFamily: AUTH.font, color: AUTH.ink[500], minWidth: 18, lineHeight: 20 },
  listText: { ...typography.bodySm, flex: 1, fontFamily: AUTH.font, lineHeight: 20, color: AUTH.ink[700] },
  tlIcon: { marginTop: 2 },
  tlBody: { flex: 1, gap: 2 },
  tlTitle: { ...typography.h5, fontFamily: AUTH.font, color: AUTH.ink[900] },
  tlTitleMuted: { color: AUTH.ink[500] },
  tlDetail: { ...typography.caption, fontFamily: AUTH.font, color: AUTH.ink[500] },

  // ── Status badge ──
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: AUTH.space.sm,
    paddingVertical: 3,
    borderRadius: AUTH.radius.sm,
  },
  statusText: { ...typography.labelSm, fontFamily: AUTH.font },

  // ── Option ──
  option: {
    backgroundColor: AUTH.surface,
    borderRadius: AUTH.radius.lg,
    borderWidth: 1,
    borderColor: AUTH.line,
    paddingHorizontal: AUTH.space.lg,
    paddingVertical: AUTH.space.md + 2,
    marginBottom: AUTH.space.md,
    ...AUTH.cardShadow,
  },
  optionSelected: { borderColor: AUTH.brand, borderWidth: 2, paddingHorizontal: AUTH.space.lg - 1, paddingVertical: AUTH.space.md + 1 },
  optionPressed: { backgroundColor: AUTH.sunken },
  optionHead: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.md },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: AUTH.radius.md,
    backgroundColor: AUTH.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  optionHeadText: { flex: 1, gap: 2 },
  optionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: AUTH.space.sm, flexWrap: 'wrap' },
  optionTitle: { ...typography.h4, fontFamily: AUTH.font, color: AUTH.ink[900] },
  optionBadge: { ...typography.labelSm, fontFamily: AUTH.font, color: AUTH.ink[500] },
  optionTagline: { ...typography.bodySm, fontFamily: AUTH.font, lineHeight: 20, color: AUTH.ink[500] },
  optionFootnote: { ...typography.caption, fontFamily: AUTH.font, color: AUTH.ink[500], marginTop: 2 },
  optionChevron: { marginLeft: AUTH.space.xs },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: AUTH.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: AUTH.brand },
  radioInner: { width: 11, height: 11, borderRadius: 6, backgroundColor: AUTH.brand },
  optionFeatures: { gap: AUTH.space.xs + 2, marginTop: AUTH.space.md },
  optionFeatureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: AUTH.space.sm },
  optionFeatureIcon: { marginTop: 3 },
  optionFeatureText: { ...typography.bodySm, flex: 1, fontFamily: AUTH.font, color: AUTH.ink[700] },

  // ── Link list ──
  linkList: {
    backgroundColor: AUTH.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: AUTH.line,
    borderRadius: AUTH.radius.lg,
    overflow: 'hidden',
    marginBottom: AUTH.space.lg,
    ...AUTH.cardShadow,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: AUTH.space.md,
    minHeight: 72,
    paddingHorizontal: AUTH.space.lg,
    paddingVertical: AUTH.space.md + 2,
    backgroundColor: AUTH.surface,
  },
  // Divider starts after the icon, the way a settings list draws it.
  linkRowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AUTH.line },
  linkRowPressed: { backgroundColor: AUTH.sunken },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: AUTH.radius.md,
    backgroundColor: AUTH.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  linkNote: { ...typography.caption, fontFamily: AUTH.font, color: AUTH.ink[500], marginTop: 2 },
  linkText: { flex: 1, gap: 2 },
  linkTitle: { ...typography.h4, fontFamily: AUTH.font, color: AUTH.ink[900] },
  linkDescription: { ...typography.bodySm, fontFamily: AUTH.font, lineHeight: 19, color: AUTH.ink[500] },

  // ── Strength ──
  strength: {
    ...typography.caption,
    fontFamily: AUTH.font,
    color: AUTH.ink[500],
    marginTop: -AUTH.space.sm,
    marginBottom: AUTH.space.md,
  },
  strengthValue: { fontWeight: typography.labelMd.fontWeight, color: AUTH.ink[700] },

  // ── OTP ──
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: AUTH.space.sm,
    position: 'relative',
  },
  otpBox: {
    flex: 1,
    height: 52,
    maxWidth: 52,
    borderRadius: AUTH.radius.md,
    borderWidth: 1,
    borderColor: AUTH.lineStrong,
    backgroundColor: AUTH.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxActive: { borderColor: AUTH.brand, borderWidth: 2 },
  otpBoxError: { borderColor: AUTH.status.error.accent },
  otpDigit: { ...typography.h2, fontFamily: AUTH.font, color: AUTH.ink[900] },
  otpHidden: {
    ...typography.h2,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    color: 'transparent',
    textAlign: 'center',
  },
});
