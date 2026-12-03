// ═══════════════════════════════════════════════════════
// FinMatrix — Company Admin Dashboard Screen v5
// Accounting-grade UI · clean surfaces · ink figures
// Benchmarked against QuickBooks / Sage 50 dashboards
// ═══════════════════════════════════════════════════════

import { useWhatsappConnect } from '../../hooks/useWhatsappConnect';
import CollectionsWhatsAppCard from './CollectionsWhatsAppCard';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StatusBar,
  Animated,
  Easing
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useAppSelector, useAppDispatch } from '../../hooks/useReduxHooks';
import { selectUser, selectFeatures } from '../Auth/authSlice';
import { selectActiveCompany, loadCompany } from '../Auth/companySlice';
import { getCompanyAPI, updateCompanyAPI } from '../../networks/auth/authNetwork';
import {
  selectDashboardStats,
  selectRecentTransactions,
  selectDeliveryOverview,
  selectDashboardAlerts,
  selectIsRefreshing,
  selectDashboardStatus,
  selectRawDashboardData,
  selectDashboardSetup,
  selectRevenueTrend,
  refreshDashboard,
  loadDashboard
} from './adminDashboardSlice';
import SetupChecklist, { SETUP_STEPS, type SetupStep } from './SetupChecklist';
import NotificationBadge from '../../components/shared/NotificationBadge';
import { fetchUnreadCount, selectUnreadCount } from '../Notifications/notificationsSlice';
import { attentionItems, overdueInvoiceCount } from '../Notifications/attentionItems';
import type { DashboardStackParamList } from '../../navigators/stacks/DashboardStack';
import type {
  DashboardStat,
  RecentTransaction,
  DeliveryOverviewData
} from '../../models/dashboardModel';
import { isFeatureVisible } from '../../utils/featureGates';
import { ReportContainer } from '../../components/reports/ReportUI';
import { C, FONT, TINT, card } from './dashboardTheme';
import RevenueTrendCard, { WINDOW_MONTHS } from './RevenueTrendCard';
import TodayCard from './TodayCard';
import { fetchDayToday, selectDaySummaryState } from '../Reports/DaySummary/daySummarySlice';
import { dayShortLabel } from '../../models/daySummaryModel';
import { THEME, HEADER_RADIUS } from '../../theme';
import { currencyPrefix } from '../../utils/currency';

// Design-system tokens (see src/theme/theme.ts).
const { colors } = THEME;

type Nav = NativeStackNavigationProp<DashboardStackParamList>;

/** How many recent transactions the dashboard shows. The rest are behind
 *  "View all", which is the whole point of that action. */
const RECENT_TX_LIMIT = 4;

// "Monday, November 9": written out, because it is a line of the header now
// rather than an uppercase chip that had to stay short.
const todayLabel = (): string =>
  new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

// 'YYYY-MM-DD' → 'as of Aug 15'. Parsed field by field on purpose: `new
// Date('2026-08-15')` is read as UTC midnight and slips a day behind in
// western time zones.
const asOfLabel = (iso?: string): string | undefined => {
  if (!iso) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  return `as of ${new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
};

// ── Skeleton pulse ────────────────────────────────────
// Per-instance animated value (a module-level singleton would let one
// unmounting skeleton stop the pulse for every other one).
const usePulse = () => {
  // Lazy state initialiser rather than a ref: it allocates the value once
  // (a ref re-runs `new Animated.Value()` on every render just to throw it
  // away) and keeps render free of ref reads.
  const [v] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 760, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 760, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
};

// ═════════════════════════════════════════════════════
// SCREEN
// ═════════════════════════════════════════════════════
const AdminDashboardScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<Nav>();

  const user = useAppSelector(selectUser);
  const company = useAppSelector(selectActiveCompany);
  const stats = useAppSelector(selectDashboardStats);
  const transactions = useAppSelector(selectRecentTransactions);
  const delivery = useAppSelector(selectDeliveryOverview);
  // Three-tier model: the SAME dashboard adapts per type — small business /
  // large org see the financial cards only; warehouse sees everything; legacy
  // (no flags, no type) = all on. Warehouse operations are hard-gated by
  // company type on top of the flags (see featureGates.ts).
  const features = useAppSelector(selectFeatures);
  const showDelivery = isFeatureVisible('delivery', features, user?.companyType);
  const showInventory = isFeatureVisible('inventory', features, user?.companyType);
  // FinMatrix Connect: the collections card shows only while it is switched on.
  const { enabled: whatsappConnectOn } = useWhatsappConnect();
  const alerts = useAppSelector(selectDashboardAlerts);
  const isRefreshing = useAppSelector(selectIsRefreshing);
  const status = useAppSelector(selectDashboardStatus);
  const rawData = useAppSelector(selectRawDashboardData);
  const setup = useAppSelector(selectDashboardSetup);
  const revenueTrend = useAppSelector(selectRevenueTrend);
  // Today at a glance (the Day Summary's headline). Staff get their own day.
  const { today: dayToday, todayLoading, todayError } = useAppSelector(selectDaySummaryState);
  const unreadNotifications = useAppSelector(selectUnreadCount);

  // Dismiss/finish the first-run checklist (FinMatrixGuide §5.7). Marks the
  // company setupCompleted; the checklist then hides but every flow it links to
  // stays reachable from its section.
  // Read the id out first: closing over `company` itself would widen the
  // dependency to the whole object and defeat the memo.
  const companyId = company?.companyId;
  const dismissSetup = useCallback(async () => {
    if (companyId) {
      try {
        await updateCompanyAPI(companyId, { setupCompleted: true });
      } catch {
        /* non-blocking — still refresh to reflect any server state */
      }
    }
    dispatch(refreshDashboard());
  }, [companyId, dispatch]);

  // Only offer steps whose screen this tier actually registers — the
  // small-business and large-org navigators ship no InventoryStack.
  const setupSteps = useMemo(
    () => SETUP_STEPS.filter(s => isFeatureVisible(s.feature, features, user?.companyType)),
    [features, user?.companyType],
  );

  // Push within DashboardStack, where every checklist destination is also
  // registered. Two bugs came from not doing this: dispatching the bare screen
  // name when it lived only in a sibling tab stack was silently dropped
  // ("not handled by any navigator"), and routing into that sibling stack
  // instead landed the form on top of the other tab's history, so back went to
  // Chart of Accounts rather than the dashboard.
  const goToSetupStep = useCallback(
    (step: SetupStep) => {
      navigation.navigate(step.screen);
    },
    [navigation],
  );

  useEffect(() => {
    dispatch(loadDashboard());
    dispatch(fetchUnreadCount());
    dispatch(fetchDayToday());
  }, [dispatch]);

  // Refetch whenever the dashboard regains focus.
  //
  // DashboardStack keeps this screen mounted, so the mount effect above fires
  // exactly once per session. Anything completed from the setup checklist —
  // opening balances, a customer, a vendor, a tax rate — used to leave the
  // card showing stale progress until a manual pull-to-refresh or an app
  // reload, because goBack() re-reveals the mounted screen without remounting
  // it. refreshDashboard rather than loadDashboard so returning does not flash
  // the skeleton over content that is already on screen.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      dispatch(refreshDashboard());
      dispatch(fetchDayToday());
      // Coming back from the Notifications screen is the common case here:
      // whatever was read there should already be off the badge.
      dispatch(fetchUnreadCount());
    }, [dispatch]),
  );

  useEffect(() => {
    if (!company && user?.companyId) {
      getCompanyAPI(user.companyId)
        .then(api => {
          if (api?.id) {
            dispatch(
              loadCompany({
                companyId: api.id,
                name: api.name ?? 'My Company',
                industry: api.industry ?? '',
                address: typeof api.address === 'string' ? api.address : api.address?.street ?? '',
                city: api.address?.city ?? '',
                state: api.address?.state ?? '',
                zipCode: api.address?.postalCode ?? '',
                country: api.address?.country ?? '',
                phone: api.phone ?? '',
                email: api.email ?? '',
                website: api.website ?? '',
                taxId: api.taxId ?? '',
                logo: api.logo ?? null,
                inviteCode: api.inviteCode ?? '',
                agencies: [],
                members: [],
                deliveryPersonnel: [],
                createdAt: api.createdAt ?? new Date().toISOString(),
              }),
            );
          }
        })
        .catch(() => {});
    }
  }, [user?.companyId, company, dispatch]);

  const onRefresh = useCallback(() => {
    dispatch(refreshDashboard());
    dispatch(fetchUnreadCount());
    dispatch(fetchDayToday());
  }, [dispatch]);

  const isInitialLoading = status === 'loading' && stats.length === 0;
  const companyLabel = company?.name ?? 'FinMatrix';

  // formatted stat lookup by id (formatting stays in the slice)
  const statById = useMemo(
    () => Object.fromEntries(stats.map(st => [st.id, st])) as Record<string, DashboardStat | undefined>,
    [stats],
  );

  const completedPct =
    delivery.total > 0 ? Math.round((delivery.delivered / delivery.total) * 100) : 0;

  // The bell. Its count is what the Notifications screen it opens will list:
  // the open attention items (same filter, so the two cannot disagree) plus
  // unread notifications from the server.
  //
  // This replaces two things. Tinted banners with a coloured left edge stacked
  // at the top of the body, which made routine work (a delivery without a
  // rider) look like an error. And a header chip, "2 items need attention",
  // that gave a count without saying of what. The facts each banner carried
  // are still on the cards they belong to: overdue on Receivables, pending on
  // Deliveries, the amount on Payables.
  const attention = useMemo(() => attentionItems(alerts, { showDelivery }), [alerts, showDelivery]);
  const bellCount = attention.length + unreadNotifications;
  const overdueCount = overdueInvoiceCount(alerts);

  // Four, not the eight the slice holds. This was the longest block on the
  // dashboard and pushed Revenue and everything under it off-screen. Capped
  // here rather than in the serializer: how much of the feed the dashboard
  // chooses to show is a presentation decision, and the data stays whole for
  // anything else reading it. It also gives "View all" something to be for.
  const recentTransactions = useMemo(
    () => transactions.slice(0, RECENT_TX_LIMIT),
    [transactions],
  );

  // A row links to its own document. `kind` comes from the API through the
  // serializer; anything this build cannot open returns undefined and the row
  // renders inert rather than routing on a guess.
  //
  // Opened on THIS stack, not by jumping into TransactionsStack. Jumping left
  // the document on the Transactions tab, so tapping that tab afterwards
  // reopened it instead of showing the hub — the same thing the Revenue link
  // was doing to the Reports tab.
  const openTransaction = useCallback(
    (tx: RecentTransaction) => {
      if (tx.kind === 'invoice') {
        return () => navigation.navigate('InvoiceDetail', { invoiceId: tx.id });
      }
      if (tx.kind === 'bill') {
        return () => navigation.navigate('BillDetail', { billId: tx.id });
      }
      return undefined;
    },
    [navigation],
  );

  return (
    <ReportContainer>
      <StatusBar barStyle="light-content" backgroundColor={C.navy[0]} />

      {/* ── Header ───────────────────────────────────── */}
      <LinearGradient colors={C.navy} style={s.header}>

        <View style={s.headerTopRow}>
          <View style={s.headerTextBlock}>
            <Text style={s.companyName} numberOfLines={1}>{companyLabel}</Text>
            <Text style={s.headerDate} numberOfLines={1}>{todayLabel()}</Text>
          </View>
          <View style={s.headerActions}>
            {/* Global search lives here rather than in the action grid. It is
                not a "create something" action, and the owner's More hub has
                no Search row — so with the grid trimmed to four documents this
                is the only way in. */}
            <TouchableOpacity
              style={s.headerIconBtn}
              onPress={() => navigation.navigate('GlobalSearch')}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Search"
            >
              <Feather name="search" size={19} color={colors.neutral0} />
            </TouchableOpacity>
            <TouchableOpacity
              style={s.headerIconBtn}
              onPress={() => navigation.navigate('Notifications')}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={bellCount > 0 ? `Notifications, ${bellCount} new` : 'Notifications'}
            >
              <Feather name="bell" size={19} color={colors.neutral0} />
              <NotificationBadge count={bellCount} ringColor={C.navy[0]} />
            </TouchableOpacity>
          </View>
        </View>
      </LinearGradient>

      {/* ── Body ─────────────────────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: C.canvas }}
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={C.brand} />}
      >
        {isInitialLoading ? (
          <DashboardSkeleton />
        ) : (
          <>
            {/* ── Guided first-run setup checklist (§5.7) ─ */}
            {setup && !setup.completed && setupSteps.length > 0 && (
              <SetupChecklist
                setup={setup}
                steps={setupSteps}
                onNavigate={goToSetupStep}
                onDismiss={dismissSetup}
              />
            )}

            {/* Section order is deliberate and runs money → operations →
                do something → history: what is owed and owing, then the two
                things a warehouse day actually turns on (deliveries, stock),
                then the documents you would raise about them, and only then
                the trend and the log. Revenue sits below the fold on purpose —
                it is a review figure, not something acted on. */}

            {/* ── Receivables / Payables ─────────────── */}
            {/* The Receivables and Payables lists are shared record screens,
                registered on this tab too (navigations-maps/sharedRecords), so
                each tile is a push and back returns to the dashboard. They used
                to hop into the Transactions tab, where back landed on its hub
                (QA #3, #4). */}
            {/* ── Today ────────────────────────────────
                The day so far, first: what was sold and collected today is
                the question an owner opens the app with. The card opens the
                Day Summary, pushed on this stack so back returns here. */}
            <Section
              title={dayToday?.scope.ownOnly ? 'My day' : 'Today'}
              caption={dayToday ? dayShortLabel(dayToday.date) : undefined}
              action="Day summary"
              onAction={() => navigation.navigate('DaySummary')}
            >
              <TodayCard
                summary={dayToday}
                loading={todayLoading}
                failed={!!todayError}
                onOpen={() => navigation.navigate('DaySummary')}
              />
            </Section>

            <Section title="Financials" caption={asOfLabel(rawData?.period?.endDate)}>
              <View style={s.statRow}>
                <StatCard
                  icon="arrow-down-left"
                  tint={C.info}
                  tintBg={TINT.info}
                  value={statById.ar?.value ?? `${currencyPrefix()}0`}
                  label="Receivables"
                  sub={overdueCount > 0 ? `${overdueCount} overdue` : 'Due from customers'}
                  subTone={overdueCount > 0 ? C.neg : undefined}
                  onPress={() => (navigation as NativeStackNavigationProp<Record<string, object>>).navigate('InvoiceList')}
                />
                <StatCard
                  icon="arrow-up-right"
                  tint={C.warn}
                  tintBg={TINT.warn}
                  value={statById.ap?.value ?? `${currencyPrefix()}0`}
                  label="Payables"
                  sub="Owed to suppliers"
                  onPress={() => (navigation as NativeStackNavigationProp<Record<string, object>>).navigate('BillList')}
                />
              </View>
            </Section>

            {/* ── Deliveries (warehouse tier only) ─────
                The card summarises deliveries — pending, in transit,
                delivered, assigned — so "View all" opens the delivery monitor,
                which shows every one of them under that same breakdown. It
                used to open the team roster, which is people. The roster is
                still one tap away under More. */}
            {showDelivery && (
              <Section title="Deliveries" action="View all" onAction={() => navigation.navigate('DeliveryMonitor')}>
                <DeliveryProgressCard delivery={delivery} completedPct={completedPct} />
              </Section>
            )}

            {/* ── Collections on WhatsApp (FinMatrix Connect) ── */}
            {whatsappConnectOn && (
              <Section
                title="Collections on WhatsApp"
                action="Settings"
                onAction={() =>
                  (navigation as NativeStackNavigationProp<Record<string, object>>).navigate('MoreStack', {
                    screen: 'WhatsAppConnect',
                    // Back returns to the More hub, not straight to the Dashboard.
                    initial: false,
                  })
                }
              >
                <CollectionsWhatsAppCard />
              </Section>
            )}

            {/* ── Inventory (inventory-enabled tiers) ── */}
            {showInventory && (
              <Section
                title="Inventory"
                action="View all"
                onAction={() => (navigation as NativeStackNavigationProp<Record<string, object>>).navigate('InventoryStack', { screen: 'InventoryList' })}
              >
                <InventoryCard count={rawData?.inventoryItems ?? 0} onPress={() => (navigation as NativeStackNavigationProp<Record<string, object>>).navigate('InventoryStack', { screen: 'InventoryList' })} />
              </Section>
            )}

            {/* ── Quick actions ──────────────────────────
                Four documents, in the order the two cycles run: sell
                (invoice, sales order) then buy (purchase order, bill). Every
                tile opens a blank form — this grid creates, it does not
                navigate. Inventory, Deliveries and Agencies used to sit here
                as well, but each already has its own card or a More row, so
                they were shortcuts to places one tap away. */}
            <Section title="Quick actions">
              <View style={s.actionsGrid}>
                <View style={s.actionsRow}>
                  <ActionTile icon="file-text" label="New invoice" onPress={() => navigation.navigate('InvoiceForm')} />
                  <ActionTile icon="clipboard" label="New sales order" onPress={() => navigation.navigate('SalesOrderForm')} />
                </View>
                <View style={s.actionsRow}>
                  <ActionTile icon="shopping-cart" label="New purchase order" onPress={() => navigation.navigate('POForm')} />
                  <ActionTile icon="file-plus" label="New bill" onPress={() => navigation.navigate('BillForm')} />
                </View>
              </View>
            </Section>

            {/* ── Revenue trend (live analytics series) ─
                The window is fixed, so the caption states it. It used to count
                the points the API returned, which read "Last 1 months" for a
                company in its first month. */}
            <Section
              title="Revenue"
              caption={revenueTrend && revenueTrend.length > 0 ? `Last ${WINDOW_MONTHS} months` : undefined}
              action="View all"
              onAction={() => navigation.navigate('AnalyticsDashboard')}
            >
              <RevenueTrendCard points={revenueTrend} />
            </Section>

            {/* ── Recent transactions ────────────────── */}
            {/* "View all" goes to the Transactions hub, not InvoiceList. This
                card mixes invoices and bills, so a link to the invoice list
                could not contain half of what it sits under. The hub lists
                both, along with the other document types. */}
            <Section
              title="Recent transactions"
              action={transactions.length > 0 ? 'View all' : undefined}
              onAction={() => (navigation as NativeStackNavigationProp<Record<string, object>>).navigate('TransactionsStack', { screen: 'TransactionsHub' })}
            >
              {transactions.length > 0 ? (
                <View style={s.txCard}>
                  {recentTransactions.map((tx, i) => (
                    <TransactionRow
                      key={tx.id}
                      tx={tx}
                      isLast={i === recentTransactions.length - 1}
                      onPress={openTransaction(tx)}
                    />
                  ))}
                </View>
              ) : (
                <TouchableOpacity style={s.emptyCard} activeOpacity={0.85} onPress={() => navigation.navigate('InvoiceForm')}>
                  <Feather name="inbox" size={22} color={C.ink3} style={s.emptyIcon} />
                  <Text style={s.emptyTitle}>No activity yet</Text>
                  <Text style={s.emptySub}>Create your first invoice or bill to start tracking transactions here.</Text>
                  <View style={s.emptyCta}>
                    <Feather name="plus" size={13} color={C.brand} />
                    <Text style={s.emptyCtaText}>New invoice</Text>
                  </View>
                </TouchableOpacity>
              )}
            </Section>

            <View style={{ height: 28 }} />
          </>
        )}
      </ScrollView>
    </ReportContainer>
  );
};

// ═════════════════════════════════════════════════════
// SUB-COMPONENTS
// ═════════════════════════════════════════════════════

interface SectionProps {
  title: string;
  caption?: string;
  action?: string;
  onAction?: () => void;
}

const SectionHeader: React.FC<SectionProps> = ({ title, caption, action, onAction }) => (
  <View style={s.sectionHeader}>
    <View style={s.sectionTitleWrap}>
      <Text style={s.sectionTitle}>{title}</Text>
      {caption && <Text style={s.sectionCaption}>{caption}</Text>}
    </View>
    {action && (
      <TouchableOpacity onPress={onAction} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={s.sectionAction}>{action}</Text>
      </TouchableOpacity>
    )}
  </View>
);

/**
 * A heading and the content it labels, as one block.
 *
 * Every section used to be loose siblings of the ScrollView — a header, then a
 * card, sometimes wrapped in a fragment — held apart by one `gap` with the
 * header pulling itself back up by a negative margin. That spaced a heading
 * from its own card almost exactly as far as from the section above it, so the
 * screen read as one continuous stream, and any reorder meant moving two or
 * three nodes and hoping the spacing followed.
 *
 * Binding them means the gap inside a section (10) can be tighter than the gap
 * between sections (22) — proximity is what makes a heading look like it
 * belongs to what is under it — and a reorder moves one block.
 */
const Section: React.FC<SectionProps & { children: React.ReactNode }> = ({ children, ...header }) => (
  <View style={s.section}>
    <SectionHeader {...header} />
    {children}
  </View>
);

// ── AR / AP stat card ─────────────────────────────────
const StatCard: React.FC<{
  icon: string;
  /** The glyph colour. `tintBg` is its matching chip surface (see TINT). */
  tint: string;
  tintBg: string;
  value: string;
  label: string;
  sub: string;
  /** Colours the sub line when it carries a fact worth noticing (e.g. "2 overdue"). */
  subTone?: string;
  onPress?: () => void;
}> = ({ icon, tint, tintBg, value, label, sub, subTone, onPress }) => (
  <TouchableOpacity style={s.statCard} activeOpacity={0.8} onPress={onPress}>
    <View style={s.statTopRow}>
      <View style={[s.statIcon, { backgroundColor: tintBg }]}>
        <Feather name={icon as keyof typeof Feather.glyphMap} size={15} color={tint} />
      </View>
      <Feather name="chevron-right" size={16} color={C.ink3} />
    </View>
    <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{value}</Text>
    <Text style={s.statLabel}>{label}</Text>
    <Text style={[s.statSub, subTone ? { color: subTone } : null]}>{sub}</Text>
  </TouchableOpacity>
);

// ── Delivery progress card ────────────────────────────
// The four statuses are listed as a legend for the bar above them: each row's
// dot is the colour of its segment. They used to be four bordered tiles with
// uppercase labels, which was four frames inside a framed card, too tight for
// "IN TRANSIT" at phone width. They also had Assigned in a blue that never
// appeared in the bar, because the bar merged it into the amber "waiting"
// segment.
//
// The rows read in the order a delivery moves: Pending → Assigned (top row),
// then In transit → Delivered (bottom row). The bar starts with Delivered, so
// its green part reads as progress from the left. The rows are two explicit
// rows of two, for the same reason the quick-action grid is (see
// `actionsGrid`): a percentage-width wrap does not resolve inside the
// ScrollView.
type DeliveryStatusKey = 'pending' | 'assigned' | 'inTransit' | 'delivered';
const DELIVERY_STATUS: Record<DeliveryStatusKey, { label: string; color: string }> = {
  pending: { label: 'Pending', color: C.warn },
  assigned: { label: 'Assigned', color: C.info },
  inTransit: { label: 'In transit', color: C.indigo },
  delivered: { label: 'Delivered', color: C.pos },
};
const BAR_ORDER: DeliveryStatusKey[] = ['delivered', 'inTransit', 'assigned', 'pending'];
const LEGEND_ROWS: DeliveryStatusKey[][] = [['pending', 'assigned'], ['inTransit', 'delivered']];

export const DeliveryProgressCard: React.FC<{ delivery: DeliveryOverviewData; completedPct: number }> = ({
  delivery, completedPct
}) => {
  const hasData = delivery.total > 0;
  // The server's total also counts orders in none of the four statuses
  // (cancelled, returned, unassigned). That share stays as bare track, so the
  // green part is as long as the completion figure says. Without it the bar was
  // split among the four alone and read fuller than the percentage: 24 of 38
  // delivered drew as 24 of 29.
  const listed = BAR_ORDER.reduce((sum, key) => sum + delivery[key], 0);
  const unlisted = Math.max(0, delivery.total - listed);
  return (
    <View style={s.card}>
      <View style={s.deliveryHeader}>
        <View>
          <Text style={s.deliveryPct}>{completedPct}%</Text>
          <Text style={s.mutedSm}>Completion rate</Text>
        </View>
        <View style={s.totalPill}>
          <Feather name="truck" size={12} color={C.slate} />
          <Text style={s.totalPillText}>{delivery.total} total</Text>
        </View>
      </View>

      <View style={s.segTrack}>
        {hasData ? (
          <>
            {BAR_ORDER.map(key =>
              delivery[key] > 0 ? (
                <View key={key} style={{ flex: delivery[key], backgroundColor: DELIVERY_STATUS[key].color }} />
              ) : null,
            )}
            {unlisted > 0 && <View style={{ flex: unlisted }} />}
          </>
        ) : (
          <View style={{ flex: 1, backgroundColor: C.lineSoft }} />
        )}
      </View>

      <View style={s.legend}>
        {LEGEND_ROWS.map(row => (
          <View key={row.join('-')} style={s.legendRow}>
            {row.map(key => {
              const { label, color } = DELIVERY_STATUS[key];
              const value = delivery[key];
              return (
                <View key={key} style={s.legendItem} accessible accessibilityLabel={`${label}, ${value}`}>
                  <View style={[s.legendDot, { backgroundColor: color }]} />
                  <Text style={s.legendLabel} numberOfLines={1}>{label}</Text>
                  <Text style={[s.legendValue, value === 0 && s.legendValueZero]}>{value}</Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
};

// ── Action tile ───────────────────────────────────────
// No colour prop, and no chip behind the glyph. The six tiles each carried a
// different hue — brand, blue, teal, indigo, amber, slate — which made a
// rainbow out of things that rank the same. Replacing that with one tinted
// square just traded a rainbow for a row of grey boxes: the card already has a
// surface and a border, so a second filled shape inside it is one frame too
// many. The icon sits on the card. Colour is kept where it carries a fact
// (delivery status, money in vs out, alert severity).
const ActionTile: React.FC<{ icon: string; label: string; onPress: () => void }> = ({
  icon, label, onPress
}) => (
  <TouchableOpacity
    style={s.actionTile}
    onPress={onPress}
    activeOpacity={0.75}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Feather name={icon as keyof typeof Feather.glyphMap} size={22} color={C.brand} />
    <Text style={s.actionLabel} numberOfLines={2}>{label}</Text>
  </TouchableOpacity>
);

// ── Inventory card ────────────────────────────────────
// The badge shows only in the case worth acting on. It used to read "Tracked"
// whenever the count was above zero — a green badge next to a number, saying
// what the number already said.
const InventoryCard: React.FC<{ count: number; onPress?: () => void }> = ({ count, onPress }) => (
  <TouchableOpacity style={s.invCard} onPress={onPress} activeOpacity={0.8}>
    <Feather name="package" size={22} color={C.brand} />
    <View style={{ flex: 1 }}>
      <Text style={s.invCount}>{count}</Text>
      <Text style={s.mutedSm}>Items in stock</Text>
    </View>
    {count === 0 && (
      <View style={s.invBadge}>
        <Text style={s.invBadgeText}>Empty</Text>
      </View>
    )}
    <Feather name="chevron-right" size={18} color={C.ink3} />
  </TouchableOpacity>
);

// ── Transaction row ───────────────────────────────────
// The label comes from `kind`, not from the arrow direction. `onPress` is
// omitted for a document type this build cannot open, and the row then renders
// as plain text rather than as a link to nowhere.
const TransactionRow: React.FC<{
  tx: RecentTransaction;
  isLast: boolean;
  onPress?: () => void;
}> = ({ tx, isLast, onPress }) => {
  const isIncome = tx.type === 'income';
  const tone = isIncome ? C.pos : C.neg;
  const label = tx.kind === 'invoice' ? 'Invoice' : tx.kind === 'bill' ? 'Bill' : '';

  return (
    <TouchableOpacity
      style={[s.txRow, !isLast && s.txDivider]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.6}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${tx.description}, ${tx.amount}` : undefined}
    >
      <View style={[s.txIcon, { backgroundColor: isIncome ? TINT.pos : TINT.neg }]}>
        <Feather name={isIncome ? 'arrow-down-left' : 'arrow-up-right'} size={14} color={tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.txDesc} numberOfLines={1}>{tx.description}</Text>
        <Text style={s.txDate}>{tx.date}</Text>
      </View>
      <View style={s.txRight}>
        <Text style={[s.txAmount, { color: tone }]}>{isIncome ? '+' : '−'} {tx.amount}</Text>
        {!!label && <Text style={s.txType}>{label}</Text>}
      </View>
      {onPress && <Feather name="chevron-right" size={16} color={C.ink3} />}
    </TouchableOpacity>
  );
};

// ── Skeleton ──────────────────────────────────────────
const Skel: React.FC<{ w: number | string; h: number; r?: number; style?: Record<string, string | number> }> = ({ w, h, r = 8, style }) => {
  const opacity = usePulse();
  const animatedStyle: Record<string, string | number | Animated.Value> = { height: h, borderRadius: r, backgroundColor: THEME.colors.border, opacity };
  if (typeof w === 'number') {
    animatedStyle.width = w;
  } else if (typeof w === 'string') {
    animatedStyle.width = w;
  }
  return <Animated.View style={[animatedStyle, style]} />;
};

/**
 * The first three sections, drawn at the sizes the real ones occupy.
 *
 * It mirrors the running order deliberately: a placeholder that settles into a
 * different arrangement than it drew is worse than none, because the content
 * appears to jump. So this tracks the order above — stats, the delivery card,
 * the four-tile grid — and stops there rather than guessing at what is below
 * the fold.
 */
const DashboardSkeleton: React.FC = () => (
  <View style={{ gap: 22 }}>
    <View style={s.section}>
      <View style={s.sectionHeader}><Skel w={130} h={15} r={5} /></View>
      <View style={s.statRow}>
        {[0, 1].map(i => (
          <View key={i} style={[s.statCard, { gap: 8 }]}>
            <Skel w={34} h={34} r={11} />
            <Skel w={'70%'} h={20} r={6} style={{ marginTop: 6 }} />
            <Skel w={'55%'} h={10} r={4} />
          </View>
        ))}
      </View>
    </View>

    <View style={s.section}>
      <View style={s.sectionHeader}><Skel w={96} h={15} r={5} /></View>
      {/* Same surface as the delivery card, and the same three blocks: the
          completion figure, the segmented track, the two rows of the status
          legend. */}
      <View style={[s.card, { gap: 12 }]}>
        <Skel w={'42%'} h={28} r={7} />
        <Skel w={'100%'} h={8} r={4} />
        <View style={s.legend}>
          {[0, 1].map(row => (
            <View key={row} style={s.legendRow}>
              {[0, 1].map(i => (
                <View key={i} style={{ flex: 1 }}><Skel w={'100%'} h={12} r={4} /></View>
              ))}
            </View>
          ))}
        </View>
      </View>
    </View>

    <View style={s.section}>
      <View style={s.sectionHeader}><Skel w={100} h={15} r={5} /></View>
      <View style={s.actionsGrid}>
        {[0, 1].map(row => (
          <View key={row} style={s.actionsRow}>
            {[0, 1].map(i => (
              <View key={i} style={s.actionTile}>
                <Skel w={22} h={22} r={5} />
                <Skel w={'70%'} h={10} r={4} style={{ marginTop: 6 }} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  </View>
);

// ═════════════════════════════════════════════════════
// STYLES
// ═════════════════════════════════════════════════════
const s = StyleSheet.create({
  // Header
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
    borderBottomLeftRadius: HEADER_RADIUS,
    borderBottomRightRadius: HEADER_RADIUS,
    overflow: 'hidden',
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerTextBlock: { flex: 1 },
  // h2, the same role ReportHeader gives its title, so the dashboard heading
  // matches Transactions / Reports / Inventory / More. It was h3 — 19px against
  // their 22 — which made the one screen without a back arrow also the one with
  // a smaller title. The letterSpacing override is dropped with it: h2 carries
  // its own (-0.3), and repeating a different value here is what let the two
  // drift apart.
  companyName: { ...THEME.typography.h2, color: colors.neutral0, fontFamily: FONT },
  // The screen-subtitle role from the type scale (bodySm, white at 62%) — the
  // same line ReportHeader puts under every other screen's title.
  headerDate: { ...THEME.typography.bodySm, color: 'rgba(255,255,255,0.62)', fontFamily: FONT, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // 38px square: the 44pt minimum target is met by the hitSlop, so the visible
  // button can stay small enough not to compete with the company name.
  headerIconBtn: {
    width: 38, height: 38, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },

  // Body
  // 22 between sections against 10 inside one (see `section`). The two numbers
  // are what separate the blocks; when they were 16 and 10 the whole screen
  // read as a single list.
  body: { paddingTop: 16, paddingBottom: 28, gap: 22 },

  // Section
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  sectionTitle: { ...THEME.typography.labelLg, color: C.ink, letterSpacing: -0.2, fontFamily: FONT },
  sectionCaption: { ...THEME.typography.caption, color: C.ink3, fontFamily: FONT },
  sectionAction: { ...THEME.typography.labelSm, color: C.brand, fontFamily: FONT },

  // Generic card
  card: { ...card, marginHorizontal: 16, padding: 16 },

  // AR / AP grid
  statRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  statCard: { ...card, flex: 1, padding: 14 },
  statTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  statIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statValue: { ...THEME.typography.h2, color: C.ink, fontFamily: FONT, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  statLabel: { ...THEME.typography.labelSm, color: C.ink2, fontFamily: FONT, marginTop: 3 },
  statSub: { ...THEME.typography.caption, color: C.ink3, fontFamily: FONT, marginTop: 1 },

  // Delivery
  deliveryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  deliveryPct: { ...THEME.typography.displayMd, color: C.ink, fontFamily: FONT, lineHeight: 34, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  mutedSm: { ...THEME.typography.caption, color: C.ink3, fontFamily: FONT, marginTop: 2 },
  totalPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.canvas, borderWidth: 1, borderColor: C.line, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  totalPillText: { ...THEME.typography.labelSm, color: C.ink2, fontFamily: FONT, fontVariant: ['tabular-nums'] },
  segTrack: { height: 8, flexDirection: 'row', backgroundColor: C.lineSoft, borderRadius: 4, overflow: 'hidden', gap: 2, marginBottom: 16 },
  // Status legend. A hairline above the rows separates the summary (figure and
  // bar) from the breakdown, so the rows need no frame of their own.
  legend: { borderTopWidth: 1, borderTopColor: C.lineSoft, paddingTop: 14, gap: 12 },
  legendRow: { flexDirection: 'row', gap: 24 },
  legendItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { ...THEME.typography.bodySm, color: C.ink2, fontFamily: FONT, flex: 1 },
  legendValue: { ...THEME.typography.h5, color: C.ink, fontFamily: FONT, fontVariant: ['tabular-nums'] },
  // A zero is shown in a lighter ink, so the statuses that have deliveries stand out.
  legendValueZero: { color: C.ink3, fontWeight: THEME.typography.labelSm.fontWeight },

  // Quick actions — a 2 × 2 grid, as two explicit rows of two.
  //
  // Not a wrapping row with a percentage basis. That was the first attempt and
  // it laid all four out side by side: a percentage flex-basis needs a
  // definite main-size on the parent to resolve against, and nested inside the
  // ScrollView's content container it does not get one — so it fell back to
  // auto and nothing ever wrapped. Two rows of `flex: 1` is the same shape
  // `statRow` above already uses for the AR/AP pair, needs no percentage, and
  // cannot wrap wrongly because there is nothing to wrap.
  actionsGrid: { paddingHorizontal: 16, gap: 12 },
  actionsRow: { flexDirection: 'row', gap: 12 },
  actionTile: { ...card, flex: 1, paddingVertical: 18, paddingHorizontal: 12, alignItems: 'center', gap: 10 },
  // minHeight is two lines of overline (2 × 14), so "New invoice" on one line
  // and "New purchase order" on two still make tiles of equal height.
  actionLabel: { ...THEME.typography.overline, color: C.ink, textAlign: 'center', fontFamily: FONT, minHeight: 28 },

  // Inventory
  invCard: { ...card, marginHorizontal: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  invCount: { ...THEME.typography.displaySm, color: C.ink, fontFamily: FONT, lineHeight: 28, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  invBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: TINT.warn },
  invBadgeText: { ...THEME.typography.overline, fontFamily: FONT, color: C.warn },

  // Transactions
  txCard: { ...card, marginHorizontal: 16, padding: 0, overflow: 'hidden' },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 12 },
  txDivider: { borderBottomWidth: 1, borderBottomColor: C.lineSoft },
  txIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  txDesc: { ...THEME.typography.labelMd, color: C.ink, fontFamily: FONT },
  txDate: { ...THEME.typography.caption, color: C.ink3, marginTop: 2, fontFamily: FONT },
  txRight: { alignItems: 'flex-end', gap: 3 },
  txAmount: { ...THEME.typography.labelMd, fontFamily: FONT, fontVariant: ['tabular-nums'] },
  txType: { ...THEME.typography.overline, color: C.ink3, fontFamily: FONT },

  // Empty
  emptyCard: { ...card, marginHorizontal: 16, paddingVertical: 26, paddingHorizontal: 16, alignItems: 'center', gap: 6, borderStyle: 'dashed', borderColor: C.line },
  emptyIcon: { marginBottom: 4 },
  emptyTitle: { ...THEME.typography.h5, color: C.ink, fontFamily: FONT },
  emptySub: { ...THEME.typography.caption, color: C.ink3, textAlign: 'center', fontFamily: FONT, lineHeight: 17 },
  emptyCta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9, backgroundColor: TINT.brand },
  emptyCtaText: { ...THEME.typography.labelSm, color: C.brand, fontFamily: FONT },
});

export default AdminDashboardScreen;