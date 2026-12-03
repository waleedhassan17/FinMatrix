// ═══════════════════════════════════════════════════════
// FinMatrix — Invoice Detail Screen
// Professional invoice preview with company info, bill-to,
// metadata, line items table, totals, payment history,
// remaining balance, and status-based action bar.
// ═══════════════════════════════════════════════════════

import React, { useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Alert } from '../../../utils/alert';
import CreditLimitModal from '../../../components/shared/CreditLimitModal';
import { creditAssessmentFrom, type CreditAssessment } from '../../../models/creditModel';
import { useCustomerCreditOnAccount } from '../../../hooks/useCustomerCreditOnAccount';
import { Feather } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

import { THEME } from '../../../utils/theme';
import { useAppDispatch, useAppSelector } from '../../../hooks/useReduxHooks';
import { usePendingApprovals } from '../../../hooks/usePendingApprovals';
import { hasOutstandingPaymentFor } from '../../../models/approvalModel';
import {
  fetchInvoiceDetail,
  resetInvoiceDetail,
  selectInvoiceDetail,
  selectInvoicePayments,
  selectInvoiceDetailLoading,
  selectInvoiceDetailSending,
  selectInvoiceDetailError,
  sendInvoice,
} from './invoiceDetailSlice';
import {
  fetchInvoices,
  selectInvoices,
  upsertInvoice,
} from '../InvoiceList/invoiceListSlice';
import { useCustomerById } from '../../../hooks/usePartyPicker';
import {
  ReportContainer,
  ReportHeader,
  Badge,
  EmptyBlock,
  LoadingBlock,
  ErrorBlock,
  HeaderAction,
} from '../../../components/reports/ReportUI';
import { useContactWhatsapp, useWhatsappConnect } from '../../../hooks/useWhatsappConnect';
import MessageTimeline from '../../../components/shared/messaging/MessageTimeline';
import SendOnWhatsAppButton, { whatsappDisabledReason } from '../../../components/shared/messaging/SendOnWhatsAppButton';
import { ActionBar } from '../../../components/form/FormUI';
import { DocLineRow, DocLinesHeader } from '../../../components/transactions/DocLineRow';
import { maskWhatsapp } from '../../../utils/whatsappPreview';
import { txnStatusColor } from '../../../components/transactions/txnStatus';
import { formatCurrency, formatDate, formatQty } from '../../../utils/formatters';
import { shareInvoicePdf, openWhatsAppChat, sanitizePhoneForWhatsApp, printInvoicePdf } from '../../../utils/invoiceShare';
import { SALES_SIZES, type PrintSetup } from '../../../utils/documentPaper';
import DocumentOutput from '../../../components/shared/DocumentOutput';
import { useCompanyInfo } from '../../../utils/companyInfo';
import type { InvoiceStatus, Payment } from '../../../types';
import type { TransactionsStackParamList } from '../../../navigators/stacks/TransactionsStack';

type Nav = NativeStackNavigationProp<TransactionsStackParamList>;
type DetailRoute = RouteProp<TransactionsStackParamList, 'InvoiceDetail'>;
const { colors, radius, shadows, spacing, typography } = THEME;

// Deliberately not shared with the list screen's map. There the label sits in
// a compact pill on every row; here it has a whole header line, so the draft
// state can say what it actually means — a draft posts no journal entry, so it
// is in no report until it is posted, and "Draft" alone never conveyed that.
const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Draft — not posted',
  sent: 'Sent',
  partial: 'Partial',
  paid: 'Paid',
  overdue: 'Overdue',
  void: 'Void',
  cancelled: 'Cancelled',
};

const METHOD_LABEL: Record<string, string> = {
  cash: 'Cash',
  cheque: 'Cheque',
  bank_transfer: 'Bank Transfer',
  online: 'Online',
};

// ═══════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════
const InvoiceDetailScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<DetailRoute>();
  const dispatch = useAppDispatch();
  const companyInfo = useCompanyInfo();

  const invoiceId = route.params.invoiceId;
  const invoice = useAppSelector(selectInvoiceDetail);
  const payments = useAppSelector(selectInvoicePayments);
  const isLoading = useAppSelector(selectInvoiceDetailLoading);
  const isSending = useAppSelector(selectInvoiceDetailSending);
  const error = useAppSelector(selectInvoiceDetailError);
  const invoicesList = useAppSelector(selectInvoices);

  const [refreshing, setRefreshing] = React.useState(false);

  // ── Load data ───────────────────────────────
  // A staff member cannot record a payment directly: it goes to the owner. Two
  // things follow. The invoice stays unpaid while the request waits — correctly,
  // nothing has posted — and Record Payment would otherwise sit here fully
  // tappable, letting them file the same request over and over for the owner to
  // untangle.
  const {
    requests: paymentRequests,
    reload: loadPendingPayments,
  } = usePendingApprovals('invoice_payment', 'payment.receive');

  const paymentAwaitingApproval = useMemo(
    () => hasOutstandingPaymentFor(paymentRequests, invoiceId),
    [paymentRequests, invoiceId],
  );

  useEffect(() => {
    dispatch(fetchInvoiceDetail(invoiceId));
    // Also here, not only on focus: the listener below skips the first focus by
    // design, which would leave the button enabled on the very first render.
    void loadPendingPayments();
    return () => { dispatch(resetInvoiceDetail()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId, dispatch]);

  // Re-fetch whenever the screen regains focus (e.g. after returning from
  // Record Payment) so the balance, status badge and payment history reflect
  // the freshly-recorded payment. The initial mount is skipped — the effect
  // above already loads it.
  useEffect(() => {
    let isInitial = true;
    const unsubscribe = navigation.addListener('focus', () => {
      if (isInitial) { isInitial = false; return; }
      dispatch(fetchInvoiceDetail(invoiceId));
      // Filing a payment request goBack()s straight onto this screen, so this
      // is the path that actually locks the button.
      void loadPendingPayments();
    });
    return unsubscribe;
  }, [navigation, invoiceId, dispatch, loadPendingPayments]);

  // The invoice's customer, fetched by id — for the Bill-To block on the PDF
  // and the WhatsApp phone lookup. It was looked up in the Customers list's
  // state, which held only its first page: the 51st customer's invoice had no
  // Bill-To details and no WhatsApp button.
  const customer = useCustomerById(invoice?.customerId);
  const customerHasWhatsApp = !!sanitizePhoneForWhatsApp(customer?.phone);
  void invoicesList;

  // FinMatrix Connect: the server sends documents itself when the owner has
  // switched it on; otherwise everything below behaves exactly as before.
  const connect = useWhatsappConnect();
  const [messagesKey, setMessagesKey] = React.useState(0);
  const contact = useContactWhatsapp('customer', invoice?.customerId, connect.enabled, messagesKey);
  const whatsappNumber = contact?.whatsappE164 ?? customer?.phone ?? null;
  const contactOptedOut = contact?.status === 'opted_out';
  const canMessageCustomer =
    !!sanitizePhoneForWhatsApp(whatsappNumber) && !contactOptedOut && contact?.status !== 'not_on_whatsapp';
  const offerPostAndSend =
    connect.enabled && connect.ruleFor('invoice_issued') === 'auto' && canMessageCustomer;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      dispatch(fetchInvoiceDetail(invoiceId)),
      loadPendingPayments(),
    ]);
    setRefreshing(false);
  }, [invoiceId, dispatch, loadPendingPayments]);

  // ── Derived ─────────────────────────────────────
  const balance = useMemo(
    () => (invoice ? invoice.total - invoice.amountPaid : 0),
    [invoice],
  );

  // Credit the customer already has with us — advances and open credit memos.
  // Offered ahead of Record Payment, as on the web: an invoice the customer has
  // already paid for is settled from that credit, not by recording the same
  // cash a second time. Re-read whenever what the invoice has been paid moves.
  const invoiceCustomerId = invoice?.customerId;
  const creditOnAccount = useCustomerCreditOnAccount(invoiceCustomerId, true, invoice?.amountPaid);

  // ── Actions ─────────────────────────────────

  /** After a successful share we transition the invoice to
   *  "sent" on the backend and refresh the list behind the
   *  scenes so the status badge updates everywhere. */
  // Posting a draft is a sale, so it is checked against the credit limit.
  const [creditRefusal, setCreditRefusal] = React.useState<CreditAssessment | null>(null);

  const markAsSentOnBackend = useCallback(
    async (channel: 'whatsapp' | 'email' | 'share', toPhone?: string) => {
      if (!invoice) return;
      const action = await dispatch(
        // A PDF someone already shared by hand is not sent again by Connect.
        sendInvoice({ id: invoice.id, channel, toPhone, deliverWhatsapp: connect.enabled ? false : undefined }),
      );
      const refused = creditAssessmentFrom((action as any)?.payload);
      if (refused) {
        setCreditRefusal(refused);
        return;
      }
      // Keep the list slice in sync without a full re-fetch.
      const payload: any = (action as any)?.payload;
      const updated = payload?.data?.invoice;
      if (updated) dispatch(upsertInvoice(updated));
      else dispatch(fetchInvoices());
    },
    [dispatch, invoice, connect.enabled],
  );

  const handleSharePdf = useCallback(async (setup?: PrintSetup) => {
    if (!invoice) return;
    const result = await shareInvoicePdf({ invoice, customer, company: companyInfo, setup });
    if (result.shared && invoice.status === 'draft') {
      await markAsSentOnBackend('share');
    }
  }, [invoice, customer, companyInfo, markAsSentOnBackend]);

  // Printing hands the customer a copy but sends nothing: a draft stays a draft.
  const handlePrintPdf = useCallback(async (setup: PrintSetup) => {
    if (!invoice) return;
    await printInvoicePdf({ invoice, customer, company: companyInfo, setup });
  }, [invoice, customer, companyInfo]);

  /**
   * Post a draft to the books without sharing it.
   *
   * A draft posts no journal entry — correct accounting, since a draft is not
   * a transaction. But the ONLY way to leave that state used to be completing
   * the OS share sheet: cancel the sheet and the invoice stayed a draft,
   * absent from the ledger and every report, with no button anywhere that
   * would post it. Sharing a PDF and recognising revenue are two different
   * decisions and now have two different buttons.
   *
   * Confirms first, because this is the moment the sale enters the books.
   */
  const postWithOverride = useCallback(
    async (overrideReason: string) => {
      if (!invoice) return;
      try {
        await dispatch(sendInvoice({ id: invoice.id, channel: 'share', overrideReason })).unwrap();
        dispatch(fetchInvoices());
      } catch (e: any) {
        Alert.alert('Could not post', e?.message ?? 'Failed to post the invoice.');
      }
    },
    [dispatch, invoice],
  );

  /**
   * `deliver`: undefined = the company's rule (Connect off: nothing is sent),
   * true = post and send on WhatsApp now, false = post only.
   */
  const handlePostToBooks = useCallback((deliver?: boolean) => {
    if (!invoice) return;
    const to = [contact?.name || invoice.customerName || customer?.name, maskWhatsapp(whatsappNumber)]
      .filter(Boolean)
      .join(' · ');
    Alert.alert(
      deliver ? 'Post and send on WhatsApp?' : 'Post to books?',
      deliver
        ? `Invoice ${invoice.invoiceNumber} will be posted to the general ledger and sent with its PDF to ${to} on WhatsApp.`
        : `Invoice ${invoice.invoiceNumber} will be recorded as sent and posted to the general ledger. This is what makes it show up in your reports.${deliver === false ? ' Nothing is sent on WhatsApp.' : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: deliver ? 'Post & send' : 'Post',
          onPress: async () => {
            try {
              await dispatch(
                sendInvoice({
                  id: invoice.id,
                  channel: 'share',
                  deliverWhatsapp: connect.enabled ? deliver : undefined,
                }),
              ).unwrap();
              dispatch(fetchInvoices());
              setMessagesKey(k => k + 1);
            } catch (e: any) {
              const refused = creditAssessmentFrom(e);
              if (refused) {
                setCreditRefusal(refused);
                return;
              }
              // INVOICE_ZERO_TOTAL lands here with a message naming the fix.
              Alert.alert('Could not post', e?.message ?? 'Failed to post the invoice.');
            }
          },
        },
      ],
    );
  }, [dispatch, invoice, connect.enabled, contact?.name, customer?.name, whatsappNumber]);

  /** The wa.me hand-off (Connect off). SendOnWhatsAppButton logs it. */
  const openReminderChat = useCallback(
    async () => (invoice ? openWhatsAppChat({ invoice, customer }) : { opened: false }),
    [invoice, customer],
  );

  // ── Loading / Error states ──────────────────────
  // Both keep the header, so the back affordance never disappears.
  if (isLoading && !invoice) {
    return (
      <ReportContainer>
        <ReportHeader title="Invoice" onBack={() => navigation.goBack()} />
        <LoadingBlock />
      </ReportContainer>
    );
  }

  if (error || !invoice) {
    return (
      <ReportContainer>
        <ReportHeader title="Invoice" onBack={() => navigation.goBack()} />
        <ErrorBlock message={error || 'Invoice not found'} />
      </ReportContainer>
    );
  }

  // The same action in two status branches, so it is built once.
  //
  // A badge rather than a disabled button, following the delivery sign-off:
  // "State, not a disabled control: a greyed-out Approve reads as 'try again
  // later', which is wrong. Someone else signs this off." The same is true
  // here — nothing the staff member does will unlock it, the owner has to
  // decide. It also fixes the layout: a faded primary kept "Waiting for
  // approval" on two lines beside Share and Remind, because CustomButton sets
  // no numberOfLines and the label simply wrapped, growing the whole bar.
  const recordPaymentAction = paymentAwaitingApproval ? (
    <View style={styles.waitingBadge} accessible accessibilityLabel="Payment awaiting the owner's approval">
      <Feather name="clock" size={13} color={colors.warning} />
      <Text style={styles.waitingBadgeText} numberOfLines={1}>
        Awaiting approval
      </Text>
    </View>
  ) : (
    {
      title: 'Record Payment',
      onPress: () =>
        navigation.navigate('ReceivePayment', {
          customerId: invoice.customerId,
          invoiceId: invoice.id,
        }),
    }
  );

  // Share is the same icon in the same place on every document.
  // Share and Print, at any size: full or half page, or an 80 / 58 mm receipt.
  const shareButton = (
    <DocumentOutput
      kind="Invoice"
      allowed={SALES_SIZES}
      salesDocument
      busy={isSending}
      onShare={handleSharePdf}
      onPrint={handlePrintPdf}
    />
  );

  // The reminder reaches the customer's chat only with a usable number; when
  // it cannot, the reason goes in the bar's note rather than under the button.
  const canRemind = customerHasWhatsApp || (connect.enabled && !!contact);
  const remindReason = canRemind ? whatsappDisabledReason(whatsappNumber, contactOptedOut) : null;
  const remindButton = canRemind ? (
    <SendOnWhatsAppButton
      title="Remind"
      docType="invoice"
      docId={invoice.id}
      event="reminder"
      phone={whatsappNumber}
      optedOut={contactOptedOut}
      fallback={openReminderChat}
      onSent={() => setMessagesKey(k => k + 1)}
      size="md"
      compact
      showReason={false}
    />
  ) : undefined;

  // ═════════════════════════════════════════════════════
  // RENDER
  // ═════════════════════════════════════════════════════
  return (
    <ReportContainer>
      <ReportHeader
        title={invoice.invoiceNumber}
        subtitle={invoice.customerName || customer?.name}
        onBack={() => navigation.goBack()}
        right={
          // With "Post only" / "Post & send" in the bar, Edit moves up here.
          invoice.status === 'draft' && offerPostAndSend ? (
            <HeaderAction
              label="Edit"
              icon="edit-2"
              onPress={() => navigation.navigate('InvoiceForm', { invoiceId: invoice.id })}
            />
          ) : undefined
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        {creditOnAccount > 0 && balance > 0 &&
          ['sent', 'overdue', 'partial'].includes(invoice.status) &&
          !paymentAwaitingApproval && (
          <View style={styles.advanceBanner}>
            <Feather name="info" size={14} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={styles.advanceBannerText}>
                {invoice.customerName || customer?.name || 'This customer'} has{' '}
                {formatCurrency(creditOnAccount)} on account — advances and credit memos.
              </Text>
              {/* Receive Payment with credit switched on and this invoice first
                  in line: advances and credit memos alike, and any new money
                  alongside, settled in one step. */}
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('ReceivePayment', {
                    customerId: invoice.customerId,
                    invoiceId: invoice.id,
                    useCredits: true,
                  })
                }
                accessibilityRole="button"
              >
                <Text style={styles.advanceBannerLink}>
                  Use credit ({formatCurrency(creditOnAccount)})
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── Company Info ────────────────────────── */}
        <View style={styles.invoiceCard}>
          <View style={styles.statusRow}>
            <Badge label={STATUS_LABEL[invoice.status]} color={txnStatusColor(invoice.status)} dot />
          </View>
          <Text style={styles.companyName}>{companyInfo.name}</Text>
          {(companyInfo.addressLine1 || companyInfo.addressLine2) ? (
            <Text style={styles.companyMeta}>
              {[companyInfo.addressLine1, companyInfo.addressLine2].filter(Boolean).join(', ')}
            </Text>
          ) : null}
          {(companyInfo.email || companyInfo.phone) ? (
            <Text style={styles.companyMeta}>
              {[companyInfo.email, companyInfo.phone].filter(Boolean).join('  •  ')}
            </Text>
          ) : null}

          <View style={styles.divider} />

          {/* ── Invoice heading ───────────────────── */}
          <Text style={styles.invoiceLabel}>INVOICE</Text>

          {/* ── Metadata row ──────────────────────── */}
          <View style={styles.metaRow}>
            <View style={styles.metaCol}>
              <Text style={styles.metaKey}>Invoice #</Text>
              <Text style={styles.metaVal}>{invoice.invoiceNumber}</Text>
            </View>
            <View style={styles.metaCol}>
              <Text style={styles.metaKey}>Issue Date</Text>
              <Text style={styles.metaVal}>{formatDate(invoice.issueDate)}</Text>
            </View>
            <View style={styles.metaCol}>
              <Text style={styles.metaKey}>Due Date</Text>
              <Text style={styles.metaVal}>{formatDate(invoice.dueDate)}</Text>
            </View>
          </View>

          {/* Raised from a sales order: one tap back to it (and the rest of
              its shipments and invoices). */}
          {!!invoice.salesOrderId && (
            <TouchableOpacity
              style={styles.sourceRow}
              onPress={() => navigation.navigate('SalesOrderDetail', { salesOrderId: invoice.salesOrderId! })}
              accessibilityRole="button"
              accessibilityLabel={`Open sales order ${invoice.salesOrderNumber ?? ''}`}
            >
              <Text style={styles.metaKey}>From sales order</Text>
              <Text style={styles.sourceLink}>{invoice.salesOrderNumber || 'View order'}</Text>
            </TouchableOpacity>
          )}

          <View style={styles.divider} />

          {/* ── Bill To ───────────────────────────── */}
          <Text style={styles.sectionLabel}>Bill To</Text>
          {/* GET /invoices/:id does not carry customerName — only the LIST
              endpoint decorates rows from its customerNameMap — so this read
              blank for every invoice, always. The customer is already resolved
              above for the PDF and the WhatsApp lookup; using it here is the
              fix, and it works against the deployed backend rather than waiting
              on a release. Same fallback the forms use. */}
          <Text style={styles.billToName}>
            {invoice.customerName || customer?.name || '—'}
          </Text>

          <View style={styles.divider} />

          {/* ── Line Items Table ──────────────────── */}
          <Text style={styles.sectionLabel}>Items</Text>

          <DocLinesHeader label="Description" />
          {invoice.lines.map(line => (
            <DocLineRow
              key={line.id}
              title={line.description || line.itemName}
              amount={formatCurrency(line.amount)}
              details={[`${formatQty(line.quantity)} × ${formatCurrency(line.unitPrice)} · ${line.taxRate}% tax`]}
            />
          ))}

          {/* ── Totals ────────────────────────────── */}
          <View style={styles.totalsBlock}>
            <TotalsRow label="Subtotal" value={formatCurrency(invoice.subtotal)} />
            {invoice.discountAmount > 0 && (
              <TotalsRow
                label={
                  invoice.discountType === 'percent'
                    ? `Discount (${invoice.discountValue}%)`
                    : 'Discount (Fixed)'
                }
                value={`− ${formatCurrency(invoice.discountAmount)}`}
                valueColor={colors.success}
              />
            )}
            <TotalsRow label="Tax" value={formatCurrency(invoice.taxAmount)} />

            <View style={styles.grandTotalDivider} />
            <TotalsRow label="Grand Total" value={formatCurrency(invoice.total)} bold />
            <TotalsRow label="Amount Paid" value={formatCurrency(invoice.amountPaid)} valueColor={colors.success} />
            <View style={styles.grandTotalDivider} />
            <TotalsRow
              label="Balance Due"
              value={formatCurrency(balance)}
              bold
              valueColor={balance > 0 ? colors.danger : colors.success}
            />
          </View>

          {/* ── Notes ─────────────────────────────── */}
          {!!invoice.notes && (
            <>
              <View style={styles.divider} />
              <Text style={styles.sectionLabel}>Notes</Text>
              <Text style={styles.notesText}>{invoice.notes}</Text>
            </>
          )}
        </View>

        {/* ── WhatsApp (FinMatrix Connect) ──────────── */}
        {connect.enabled && (
          <MessageTimeline docType="invoice" docId={invoice.id} refreshKey={messagesKey} />
        )}

        {/* ── Payment History ─────────────────────── */}
        <Text style={styles.outerSectionTitle}>Payment History</Text>
        {payments.length === 0 ? (
          <EmptyBlock icon="credit-card" title="No payments recorded yet" />
        ) : (
          payments.map((pmt: Payment) => (
            <View key={pmt.id} style={styles.paymentCard}>
              <View style={styles.paymentTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentNumber}>{pmt.paymentNumber}</Text>
                  <Text style={styles.paymentDate}>{formatDate(pmt.date)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.paymentAmount}>{formatCurrency(pmt.amount)}</Text>
                  <View style={styles.methodBadge}>
                    <Text style={styles.methodBadgeText}>{METHOD_LABEL[pmt.method] ?? pmt.method}</Text>
                  </View>
                </View>
              </View>
              {!!pmt.reference && (
                <Text style={styles.paymentRef}>Ref: {pmt.reference}</Text>
              )}
              {pmt.allocations
                .filter(a => a.invoiceId === invoice.id)
                .map(a => (
                  <Text key={a.invoiceId} style={styles.paymentRef}>
                    Applied {formatCurrency(a.amount)}
                    {a.invoiceBalance != null
                      ? a.invoiceBalance > 0.005
                        ? ` · ${formatCurrency(a.invoiceBalance)} still owing`
                        : ' · invoice settled'
                      : ''}
                  </Text>
                ))}
            </View>
          ))
        )}

        {/* Bottom spacer */}
        <View style={{ height: spacing.xxl * 3 }} />
      </ScrollView>

      {/* ── Action Bar ──────────────────────────────── */}
      {/* One bar, one spec: Share is the leading icon, the next step is the
          primary, the next most common action the secondary. All 48px, and no
          label wraps. Draft: posting is what puts the invoice in the ledger,
          so it gets the primary slot. */}
      {invoice.status === 'draft' && offerPostAndSend ? (
        <ActionBar
          leading={shareButton}
          secondary={{ title: 'Post only', onPress: () => handlePostToBooks(false), disabled: isSending }}
          primary={{
            title: isSending ? 'Posting…' : 'Post & send',
            onPress: () => handlePostToBooks(true),
            disabled: isSending,
            icon: 'message-circle',
          }}
        />
      ) : invoice.status === 'draft' ? (
        <ActionBar
          leading={shareButton}
          secondary={{ title: 'Edit', onPress: () => navigation.navigate('InvoiceForm', { invoiceId: invoice.id }) }}
          primary={{ title: isSending ? 'Posting…' : 'Post', onPress: () => handlePostToBooks(), disabled: isSending }}
        />
      ) : invoice.status === 'sent' || invoice.status === 'overdue' || invoice.status === 'partial' ? (
        // Sent / overdue / partial: Record Payment, with the WhatsApp reminder
        // beside it when it can reach the customer's chat.
        <ActionBar
          leading={shareButton}
          secondary={remindButton}
          primary={recordPaymentAction}
          note={remindReason ? `${remindReason}, so Remind is off.` : undefined}
        />
      ) : (
        // Paid / void / cancelled: nothing left to do with it but share it.
        <ActionBar
          leading={shareButton}
          primary={{ title: 'New Invoice', onPress: () => navigation.navigate('InvoiceForm'), icon: 'plus' }}
        />
      )}
      <CreditLimitModal
        assessment={creditRefusal}
        busy={isSending}
        onClose={() => setCreditRefusal(null)}
        onOverride={reason => {
          setCreditRefusal(null);
          void postWithOverride(reason);
        }}
        onRecordAdvance={a => {
          setCreditRefusal(null);
          navigation.navigate('ReceivePayment', { customerId: a.customerId });
        }}
      />
    </ReportContainer>
  );
};

// ═══════════════════════════════════════════════════════
// TOTALS ROW HELPER
// ═══════════════════════════════════════════════════════
const TotalsRow: React.FC<{
  label: string;
  value: string;
  bold?: boolean;
  valueColor?: string;
}> = ({ label, value, bold, valueColor }) => (
  <View style={styles.totalsRow}>
    <Text style={[styles.totalsLabel, bold && styles.totalsLabelBold]}>{label}</Text>
    <Text
      style={[
        styles.totalsValue,
        bold && styles.totalsValueBold,
        valueColor ? { color: valueColor } : undefined,
      ]}
    >
      {value}
    </Text>
  </View>
);

// ═══════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════
// The document look (letterhead, ruled table, totals block) is deliberate --
// this is what gets shared as a PDF -- so the structure stays; only the values
// move onto the design system.
const styles = StyleSheet.create({
  advanceBanner: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    marginBottom: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.warningLight,
  },
  advanceBannerText: { ...typography.caption, color: colors.textPrimary },
  advanceBannerLink: { ...typography.labelSm, color: colors.primary, marginTop: spacing.xxs },
  scrollContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },

  // ── Invoice card ───────────────────────────────
  invoiceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusRow: { flexDirection: 'row', marginBottom: spacing.xs },
  companyName: { ...typography.h3, color: colors.actionGreen, marginBottom: 2 },
  companyMeta: { ...typography.caption, color: colors.textSecondary, lineHeight: 18 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  invoiceLabel: {
    ...typography.h2,
    color: colors.actionGreen,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },

  // ── Meta row ───────────────────────────────────
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaCol: { alignItems: 'center', flex: 1 },
  metaKey: { ...typography.caption, color: colors.textTertiary, marginBottom: 2 },
  sourceRow: { marginTop: spacing.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sourceLink: { ...typography.labelMd, color: colors.primary },
  metaVal: { ...typography.labelMd, color: colors.textPrimary },

  // ── Bill To ────────────────────────────────────
  // THE section-header spec, shared with every form section header.
  sectionLabel: { ...THEME.form.sectionTitle, marginBottom: spacing.xxs },
  billToName: { ...typography.labelLg, color: colors.textPrimary },


  // ── Totals ─────────────────────────────────────
  // The card's full width: at 65% a crore-sized figure ran into its label.
  totalsBlock: { marginTop: spacing.xs },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xxs,
  },
  totalsLabel: { ...typography.bodySm, color: colors.textSecondary },
  totalsLabelBold: { ...typography.h5, color: colors.textPrimary },
  totalsValue: { ...typography.labelMd, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  totalsValueBold: { ...typography.h4, fontVariant: ['tabular-nums'] },
  grandTotalDivider: { height: 1.5, backgroundColor: colors.actionGreen, marginVertical: spacing.xxs },

  notesText: { ...typography.bodySm, color: colors.textSecondary },

  // ── Payment History ────────────────────────────
  outerSectionTitle: {
    ...typography.h4,
    color: colors.textPrimary,
    marginTop: spacing.xl,
    marginBottom: spacing.xs,
  },

  paymentCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.xs,
    ...shadows.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  paymentTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  paymentNumber: { ...typography.h5, color: colors.textPrimary },
  paymentDate: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  paymentAmount: { ...typography.h4, color: colors.success, fontVariant: ['tabular-nums'] },
  methodBadge: {
    marginTop: spacing.xxs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    backgroundColor: colors.secondary + '18',
    borderRadius: radius.xs,
  },
  methodBadgeText: { ...typography.labelSm, color: colors.secondary },
  paymentRef: { ...typography.caption, color: colors.textTertiary, marginTop: spacing.xxs },

  // Mirrors InventoryApprovalScreen's waitingBadge: warning tint, clock, and
  // centred text that wraps gracefully rather than distorting the bar.
  // The same 48px and radius as the buttons it stands in for.
  waitingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 48,
    paddingHorizontal: spacing.xs,
    borderRadius: 8,
    backgroundColor: colors.warning + '1A',
  },
  waitingBadgeText: {
    ...typography.labelSm,
    color: colors.warning,
    textAlign: 'center',
  },
});

export default InvoiceDetailScreen;
