import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { api, classifyApiFailure, type ApiFailureKind, type RequestItem } from '@/lib/api';
import { t } from '@/i18n';

const money = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);

export default function PaymentScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const router = useRouter();
  const { colors, radius, space, type } = useTheme();
  const { token } = useSession();
  const [item, setItem] = useState<RequestItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [consented, setConsented] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailure, setLoadFailure] = useState<ApiFailureKind | null>(null);
  const [paid, setPaid] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    setLoadFailure(null);
    try {
      const result = await api.getRequests(token);
      const found = result.requests.find((request) => request.id === requestId);
      if (!found || found.status !== 'accepted' || !found.payment?.enabled) {
        setError(t('payment.unavailable'));
        return;
      }
      setItem(found);
      const paymentStatus = await api.getPaymentStatus(token, found.id).catch(() => ({ paymentStatus: found.payment?.status ?? 'not_started' }));
      setPaid(paymentStatus.paymentStatus === 'paid');
    } catch (reason) {
      setLoadFailure(classifyApiFailure(reason));
    } finally {
      setLoading(false);
    }
  }, [requestId, token]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const startPayment = async () => {
    if (!token || !item || !consented || busy) return;
    if (Platform.OS === 'web') {
      setError(t('payment.nativeOnly'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const order = await api.createPaymentOrder(token, item.id);
      const { default: RazorpayCheckout } = await import('react-native-razorpay');
      const result = await RazorpayCheckout.open({
        key: order.keyId,
        amount: String(order.amount),
        currency: order.currency,
        order_id: order.orderId,
        name: 'MeraCEO',
        description: item.need?.title ?? 'Consultation test payment',
        theme: { color: colors.primary },
        retry: { enabled: true, max_count: 2 },
      });
      const verified = await api.verifyPayment(token, item.id, {
        razorpay_order_id: result.razorpay_order_id,
        razorpay_payment_id: result.razorpay_payment_id,
        razorpay_signature: result.razorpay_signature,
      });
      if (verified.paymentStatus === 'paid') {
        setPaid(true);
        setItem((current) => current ? { ...current, payment: { enabled: true, status: 'paid', amountPaise: current.payment?.amountPaise ?? null, currency: 'INR' } } : current);
      } else {
        setError(t('payment.pending'));
      }
    } catch (reason) {
      const code = typeof reason === 'object' && reason !== null && 'code' in reason ? String(reason.code) : '';
      setError(code === 'payment_cancelled' || code === '0' ? t('payment.cancelled') : t('payment.failed'));
    } finally {
      setBusy(false);
    }
  };

  const amount = item?.payment?.amountPaise;
  return (
    <TabScreen title={t('payment.title')} back footer={
      paid ? <Button label={t('payment.done')} onPress={() => router.replace('/dashboard/owner/consultations')} />
        : <Button label={amount ? t('payment.payAmount', { amount: money(amount) }) : t('payment.payTestFee')} disabled={!item || !consented || busy || loading} onPress={() => void startPayment()} />
    }>
      {loading ? <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.primary} /> : null}
      {loadFailure ? <RecoveryState compact kind={loadFailure} onRetry={() => void load()} retrying={loading} /> : null}
      {error ? <Text accessibilityRole="alert" style={[type.body, { color: colors.danger }]}>{error}</Text> : null}
      {item ? <>
        <View style={{ gap: space.xs }}>
          <Text style={[type.heading, { color: colors.text }]}>{t('payment.subtitle')}</Text>
          <Text style={[type.body, { color: colors.muted }]}>{t('payment.testOnlyNotice')}</Text>
        </View>
        <Card>
          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Icon name="calendar-outline" size={19} color={colors.primary} />
              <Text style={[type.body, { flex: 1, color: colors.text }]}>{item.need?.title ?? t('payment.consultation')}</Text>
            </View>
            <View style={{ height: 1, backgroundColor: colors.border }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <Text style={[type.body, { color: colors.muted }]}>{t('payment.testAmount')}</Text>
              <Text style={[type.heading, { color: colors.text }]}>{amount ? money(amount) : '—'}</Text>
            </View>
            <Text style={[type.caption, { color: colors.muted }]}>{t('payment.noRealCharge')}</Text>
          </View>
        </Card>
        {paid ? (
          <View accessibilityRole="summary" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.greenSoft }}>
            <Icon name="checkmark-circle-outline" size={20} color={colors.accentText} />
            <Text style={[type.body, { flex: 1, color: colors.accentText }]}>{t('payment.paid')}</Text>
          </View>
        ) : (
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consented }} onPress={() => setConsented((value) => !value)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name={consented ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={consented ? colors.primary : colors.muted} />
            <Text style={[type.caption, { flex: 1, color: colors.text }]}>{t('payment.testConsent')}</Text>
          </Pressable>
        )}
        {!paid && busy ? <Text style={[type.caption, { color: colors.muted }]}>{t('payment.processing')}</Text> : null}
      </> : null}
    </TabScreen>
  );
}
