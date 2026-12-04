import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { FilterPills } from '@/components/filter-pills';
import { ParticipantLink, participantProfile } from '@/components/participant-link';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { SearchBar } from '@/components/search-bar';
import { Avatar } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { api, classifyApiFailure, type ApiFailureKind, type Conversation } from '@/lib/api';

function personFor(conversation: Conversation, role: 'owner' | 'professional') {
  return role === 'owner' ? conversation.request.professional : conversation.request.owner;
}

function when(iso: string) {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(undefined, sameDay ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short' }).format(date);
}

export function MessagesScreen() {
  const { colors, radius, space, type } = useTheme();
  const { token, user } = useSession();
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<ApiFailureKind | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setConversations((await api.getConversations(token)).conversations);
      setFailure(null);
    }
    catch (error) { setFailure(classifyApiFailure(error)); }
    finally { setLoading(false); }
  }, [token]);
  useFocusEffect(useCallback(() => {
    void reload();
    const interval = setInterval(() => { void reload(); }, 10000);
    return () => clearInterval(interval);
  }, [reload]));

  const role = user?.role ?? 'owner';
  const unread = conversations?.reduce((count, item) => count + item.unread, 0) ?? 0;
  const term = query.trim().toLocaleLowerCase();
  const visible = conversations?.filter((item) =>
    (filter !== 'unread' || item.unread > 0) &&
    (!term || [item.request.professional?.name, item.request.owner?.businessName, item.request.need?.title, item.latestMessage?.body]
      .some((value) => value?.toLocaleLowerCase().includes(term))),
  );
  return (
    <TabScreen title={t('chat.title')} back actions={
      <Pressable accessibilityRole="button" accessibilityLabel={t('support.title')} onPress={() => router.push('/support')}
        style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
        <Icon name="help-circle-outline" size={22} color={colors.primary} />
      </Pressable>
    }>
      <View style={{ flexDirection: 'row' }}>
        <SearchBar value={query} onChangeText={setQuery} hint={t('chat.search')} />
      </View>
      <FilterPills pills={[{ value: 'all', label: t('inbox.all') }, { value: 'unread', label: t('inbox.unread', { count: unread }) }]}
        selected={filter} onSelect={(next) => { if (next) setFilter(next); }} />
      {failure ? <RecoveryState kind={failure} compact onRetry={() => void reload()} retrying={loading} /> : null}
      {conversations === null && !failure ? <RecordSkeleton /> : null}
      {visible && visible.length === 0 && !failure ? <EmptyState icon="mail-outline" title={t(term || filter === 'unread' ? 'chat.noMatches' : 'chat.emptyTitle')} body={t(term || filter === 'unread' ? 'chat.tryFilter' : 'chat.emptyBody')} /> : null}
      {visible?.length ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
          {visible.map((item, index) => {
            const other = personFor(item, role);
            const name = role === 'owner' ? item.request.professional?.name ?? '' : item.request.owner?.businessName ?? '';
            const photo = other?.photoUrl ?? null;
            const last = item.latestMessage;
            const preview = last ? `${last.senderId === user?.id ? `${t('chat.you')}: ` : ''}${last.body}` : t('chat.noPreview');
            return (
              <View key={item.request.id} style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.md, borderLeftWidth: 2,
                borderLeftColor: item.unread ? colors.primary : 'transparent',
                backgroundColor: item.unread ? colors.blueSoft : colors.surface, borderBottomWidth: index === visible.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
              <View style={{ width: 48 }}>
                <ParticipantLink href={participantProfile(item.request, role)} name={name}>
                  <Avatar name={name} url={photo} size={44} icon={role === 'owner' ? 'person' : 'business'} />
                </ParticipantLink>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}. ${preview}. ${item.unread ? t('chat.unreadCount', { count: item.unread }) : ''}`}
                onPress={() => router.push(`/messages/${item.request.id}` as Href)}
                style={({ pressed }) => ({ flex: 1, minWidth: 0, padding: space.md, minHeight: 82, opacity: pressed ? 0.72 : 1 })}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
                    <Text numberOfLines={1} style={[type.heading, { color: colors.text, flex: 1 }]}>{name}</Text>
                    {last ? <Text style={[type.footnote, { color: item.unread ? colors.primary : colors.muted }]}>{when(last.createdAt)}</Text> : null}
                  </View>
                  <Text numberOfLines={1} style={[type.caption, { color: colors.muted, fontFamily: 'DMSans_500Medium' }]}>{item.request.need?.title ?? ''}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                    <Text numberOfLines={1} style={[type.body, { color: colors.muted, flex: 1, fontFamily: item.unread ? 'DMSans_600SemiBold' : 'DMSans_400Regular' }]}>{preview}</Text>
                    {item.unread > 0 ? <View style={{ minWidth: 22, height: 22, borderRadius: radius.pill, backgroundColor: colors.primary, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}><Text style={[type.footnote, { color: colors.primaryText }]}>{item.unread > 9 ? '9+' : item.unread}</Text></View> : null}
                  </View>
                </View>
              </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </TabScreen>
  );
}
