import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { FilterPills } from '@/components/filter-pills';
import { Icon } from '@/components/icon';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { notificationPresentation } from '@/features/notifications/notification-presentation';
import { setUnread, useUnread } from '@/features/notifications/unread-store';
import { t } from '@/i18n';
import { api, classifyApiFailure, type ApiFailureKind, type AppNotification } from '@/lib/api';

function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return t('time.now');
  if (minutes < 60) return t('time.minutes', { n: minutes });
  if (minutes < 1440) return t('time.hours', { n: Math.round(minutes / 60) });
  return t('time.days', { n: Math.round(minutes / 1440) });
}

export default function Notifications() {
  const { colors, radius, space, type } = useTheme();
  const { token, user } = useSession();
  const router = useRouter();
  const unread = useUnread();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [filter, setFilter] = useState('all');
  const [failure, setFailure] = useState<ApiFailureKind | null>(null);
  const [actionFailed, setActionFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [marking, setMarking] = useState(false);

  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const result = await api.getNotifications(token);
      setItems(result.notifications);
      setUnread(result.unread);
      setFailure(null);
    } catch (error) { setFailure(classifyApiFailure(error)); }
    finally { setLoading(false); }
  }, [token]);
  useFocusEffect(useCallback(() => { void reload(); }, [reload, unread]));

  async function markAll() {
    if (!token || marking) return;
    setMarking(true);
    setActionFailed(false);
    try {
      const result = await api.markNotificationsRead(token);
      setUnread(result.unread);
      await reload();
    } catch { setActionFailed(true); }
    finally { setMarking(false); }
  }

  const visible = items?.filter((item) => filter !== 'unread' || !item.readAt);
  return (
    <TabScreen title={t('notif.title')} back actions={unread ? (
      <Pressable accessibilityRole="button" accessibilityLabel={t('notif.markAll')} onPress={() => void markAll()}
        disabled={marking} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="checkmark-circle-outline" size={23} color={colors.primary} />
      </Pressable>
    ) : undefined}>
      <FilterPills pills={[{ value: 'all', label: t('inbox.all') }, { value: 'unread', label: t('inbox.unread', { count: unread }) }]}
        selected={filter} onSelect={(next) => { if (next) setFilter(next); }} />
      {failure ? <RecoveryState kind={failure} compact onRetry={() => void reload()} retrying={loading} /> : null}
      {actionFailed ? <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>{t('common.genericError')}</Text> : null}
      {!visible && !failure ? <RecordSkeleton /> : null}
      {visible?.length === 0 && !failure ? (
        <EmptyState icon="notifications-outline" title={t('notif.emptyTitle')} body={t('notif.emptyBody')} />
      ) : null}
      {visible?.map((item, index) => {
        const isNew = !item.readAt;
        const notification = notificationPresentation(item, user?.role ?? 'owner');
        const date = new Date(item.createdAt).toDateString();
        const firstInGroup = !index || date !== new Date(visible[index - 1]!.createdAt).toDateString();
        return (
          <View key={item.id} style={{ gap: space.sm }}>
            {firstInGroup ? <Text style={[type.caption, { color: colors.muted }]}>
              {date === new Date().toDateString() ? t('inbox.today') : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(item.createdAt))}
            </Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={[notification.title, notification.detail, ago(item.createdAt)].filter(Boolean).join('. ')}
              onPress={() => {
                if (token && isNew) void api.markNotificationRead(token, item.id).then((result) => setUnread(result.unread)).catch(() => undefined);
                router.push(notification.href);
              }}
              style={({ pressed }) => ({
                borderRadius: radius.md, minHeight: 68, padding: space.md, flexDirection: 'row', gap: space.md, alignItems: 'center',
                backgroundColor: isNew ? colors.blueSoft : colors.surface, opacity: pressed ? 0.72 : 1,
              })}>
              <View style={{ width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: isNew ? colors.surface : colors.blueSoft }}>
                <Icon name={notification.icon} size={19} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: space.xs }}>
                <Text style={[type.heading, { color: colors.text }]}>{notification.title}</Text>
                {notification.detail ? <Text numberOfLines={2} style={[type.footnote, { color: colors.muted }]}>{notification.detail}</Text> : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: space.sm }}>
                <Text style={[type.footnote, { color: colors.muted }]}>{ago(item.createdAt)}</Text>
                {isNew ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary }} /> : null}
              </View>
            </Pressable>
          </View>
        );
      })}
    </TabScreen>
  );
}
