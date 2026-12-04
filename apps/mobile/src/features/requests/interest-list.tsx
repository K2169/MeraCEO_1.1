import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { ParticipantLink, participantProfile } from '@/components/participant-link';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { api, ApiError, classifyApiFailure, type ApiFailureKind, type RequestItem } from '@/lib/api';

export function InterestList({ viewer, targetId }: { viewer: 'owner' | 'professional'; targetId?: string }) {
  const { token } = useSession();
  const { colors, type, radius, space } = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<RequestItem[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [loadFailure, setLoadFailure] = useState<ApiFailureKind | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setItems((await api.getOpportunityInterests(token)).interests);
      setUnavailable(false);
      setLoadFailure(null);
    } catch (error) {
      // Older API deployments do not register the proposals collection route.
      if (error instanceof ApiError && error.status === 404 && error.code === 'Not Found') {
        setItems([]);
        setUnavailable(true);
        setLoadFailure(null);
      } else {
        setLoadFailure(classifyApiFailure(error));
      }
    }
    finally { setLoading(false); }
  }, [token]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  async function respond(item: RequestItem, action: 'accept' | 'decline') {
    if (!token || busyId) return;
    setBusyId(item.id);
    setActionError('');
    try {
      const { interest } = await api.respondToOpportunityInterest(token, item.id, action);
      setItems((current) => current?.map((row) => row.id === item.id ? interest : row) ?? [interest]);
    } catch (error) {
      setActionError(error instanceof ApiError && error.code === 'opportunity_closed' ? t('interest.closed') : t('common.genericError'));
      void reload();
    } finally {
      setBusyId(null);
    }
  }

  const target = items?.find((item) => item.id === targetId);
  const visible = target ? [target] : items;
  return (
    <View style={{ gap: space.md }}>
      <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>{t(viewer === 'owner' ? 'interest.incoming' : 'interest.sent')}</Text>
      {!items && !loadFailure ? <RecordSkeleton count={2} /> : null}
      {items?.length === 0 && !loadFailure ? (
        <Text style={[type.body, { color: colors.muted }]}>
          {t(unavailable ? 'interest.unavailable' : viewer === 'owner' ? 'interest.emptyIncoming' : 'interest.emptySent')}
        </Text>
      ) : null}
      {actionError ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{actionError}</Text> : null}
      {visible?.map((item) => {
        const other = viewer === 'owner' ? item.professional : item.owner;
        const name = viewer === 'owner' ? item.professional?.name : item.owner?.businessName;
        const identity = <><Avatar name={name ?? ''} url={other?.photoUrl} size={44} /><Text style={[type.heading, { color: colors.text, flex: 1 }]}>{name}</Text></>;
        return (
          <View key={item.id} style={{ gap: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg }}>
            <ParticipantLink href={participantProfile(item, viewer)} name={name ?? ''}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>{identity}</View>
            </ParticipantLink>
            <Text style={[type.caption, { color: colors.primary }]}>{t(`interest.${item.status}`)}</Text>
            <Text style={[type.heading, { color: colors.text }]}>{item.need?.title}</Text>
            <Text selectable style={[type.body, { color: colors.text }]}>{item.note}</Text>
            {item.proposedFeePaise ? (
              <Text style={[type.caption, { color: colors.muted }]}>{t('interest.feeAmount', {
                amount: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(item.proposedFeePaise / 100),
              })}</Text>
            ) : null}
            {item.status === 'pending' && viewer === 'owner' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                <Button label={t('interest.accept')} small disabled={busyId !== null} onPress={() => void respond(item, 'accept')} />
                <Button label={t('interest.decline')} small disabled={busyId !== null} variant="secondary" onPress={() => void respond(item, 'decline')} />
              </View>
            ) : item.status === 'accepted' ? (
              <Button label={t('chat.title')} variant="secondary" onPress={() => router.push(`/messages/${item.id}` as Href)} />
            ) : null}
          </View>
        );
      })}
      {loadFailure ? <RecoveryState compact kind={loadFailure} onRetry={() => void reload()} retrying={loading} /> : null}
    </View>
  );
}
