import { type Href, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { FilterPills } from '@/components/filter-pills';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { Icon } from '@/components/icon';

import { EmptyState } from '@/components/empty-state';
import { TabScreen } from '@/components/tab-screen';
import { BellButton } from '@/features/notifications/bell-button';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { NeedCard } from '@/features/needs/need-card';
import { api, classifyApiFailure, type ApiFailureKind, type Need } from '@/lib/api';
import { t } from '@/i18n';

import { InterestList } from './interest-list';
import { RequestCard } from './request-card';
import { useRequests } from './use-requests';

// Which requests a tab shows. "Requests" is everything still being decided or closed without a meeting;
// "Consultations" is what was accepted (or completed).
export type RequestSection = 'requests' | 'consultations' | 'proposals';

// The Requests and Consultations tabs, used by both roles. Owners see what they sent; professionals see
// what they received and can accept or decline.
export function RequestsScreen({ viewer, section: defaultSection }: { viewer: 'owner' | 'professional'; section: RequestSection }) {
  const { colors, space, type } = useTheme();
  const router = useRouter();
  const { requestId: targetRequestId, interestId, section: selectedSection } = useLocalSearchParams<{ requestId?: string; interestId?: string; section?: RequestSection }>();
  const section = interestId ? 'proposals'
    : selectedSection === 'consultations' || selectedSection === 'requests' || selectedSection === 'proposals' ? selectedSection : defaultSection;
  const { token } = useSession();
  const { requests, busyId, error, loadError, loading, reload, act, schedule } = useRequests();
  // Owners manage their needs here too (PRD section 07, "Manage requests": needs, request status, replies).
  const [needs, setNeeds] = useState<Need[] | null>(null);
  const [needsFailure, setNeedsFailure] = useState<ApiFailureKind | null>(null);
  const reloadNeeds = useCallback(async () => {
    if (!token || viewer !== 'owner') return;
    try {
      setNeeds((await api.getNeeds(token)).needs);
      setNeedsFailure(null);
    }
    catch (error) { setNeedsFailure(classifyApiFailure(error)); }
  }, [token, viewer]);
  useFocusEffect(useCallback(() => { void reloadNeeds(); }, [reloadNeeds]));
  const showNeeds = viewer === 'owner' && section === 'requests';
  const consultations = section === 'consultations';
  const initialLoading = (!requests && !loadError) || (showNeeds && !needs && !needsFailure);
  const inSection = (requests ?? []).filter((r) => (r.status === 'accepted' || r.status === 'completed') === consultations);
  // Consultations: upcoming ones first (soonest, then those without a time), completed ones last.
  const shown = consultations
    ? [...inSection].sort((a, b) => {
        if ((a.status === 'completed') !== (b.status === 'completed')) return a.status === 'completed' ? 1 : -1;
        return (a.scheduledAt ?? '9').localeCompare(b.scheduledAt ?? '9');
      })
    : inSection;
  // A notification links to this request while keeping the surrounding list context.
  const targetRequest = targetRequestId ? shown.find((request) => request.id === targetRequestId) : undefined;
  const visibleRequests = targetRequest ? [targetRequest] : shown;

  return (
    <TabScreen title={t('tab.activity')} actions={
      <>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.title')} onPress={() => router.push('/messages' as Href)} hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="mail-outline" size={21} color={colors.primary} />
        </Pressable>
        <BellButton />
      </>
    }>
      <FilterPills pills={[
        { value: 'requests' as const, label: t('tab.requests') },
        { value: 'consultations' as const, label: t('tab.consultations') },
        { value: 'proposals' as const, label: t('interest.tab') },
      ]} selected={section} onSelect={(next) => {
        if (next) router.setParams({ section: next, requestId: '', interestId: '' });
      }} />
      {section === 'proposals' ? (
        <InterestList viewer={viewer} targetId={interestId} />
      ) : (
        <>
          {initialLoading ? <RecordSkeleton /> : null}
          {showNeeds && !initialLoading ? (
            <View style={{ gap: space.md }}>
              {/* Section header: the title on the left, a small action on the right */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[type.heading, { color: colors.text }]}>{t('owner.needs')}</Text>
                <Pressable accessibilityRole="button" onPress={() => router.push('/needs/new' as Href)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                  <Icon name="add" size={18} color={colors.primary} />
                  <Text style={[type.caption, { color: colors.primary, fontSize: 14 }]}>{t('owner.postNeed')}</Text>
                </Pressable>
              </View>
              {needs?.map((need) => (
                <NeedCard key={need.id} need={need} onPress={() => router.push(`/needs/${need.id}` as Href)} />
              ))}
              <Text style={[type.heading, { color: colors.text, marginTop: space.sm }]}>{t('owner.requestsTitle')}</Text>
            </View>
          ) : null}
          {!initialLoading && requests && visibleRequests.length > 0 ? (
            <View style={{ gap: space.md }}>
              {visibleRequests.map((item) => (
                <RequestCard key={item.id} item={item} viewer={viewer} busy={busyId === item.id} onAction={(action) => act(item.id, action)} onSchedule={(iso, proposalId) => schedule(item.id, iso, proposalId)} />
              ))}
              {error ? <Text style={[type.caption, { color: colors.danger }]}>{t('request.actionFailed')}</Text> : null}
            </View>
          ) : !initialLoading && requests ? (
            consultations ? (
              <EmptyState icon="calendar-outline" title={t('consultations.emptyTitle')} body={t('consultations.emptyBody')} />
            ) : viewer === 'owner' ? (
              <EmptyState title={t('pro.noRequestsTitle')} body={t('requests.ownerEmpty')} />
            ) : (
              <EmptyState title={t('pro.noRequestsTitle')} body={t('pro.noRequestsBody')} />
            )
          ) : null}
          {loadError ? <RecoveryState kind={loadError} compact onRetry={() => void reload()} retrying={loading} /> : null}
          {showNeeds && needsFailure ? <RecoveryState kind={needsFailure} compact onRetry={() => void reloadNeeds()} /> : null}
        </>
      )}
    </TabScreen>
  );
}
