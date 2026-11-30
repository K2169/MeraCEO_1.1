import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { EmptyState } from '@/components/empty-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { setUnread } from '@/features/notifications/unread-store';
import { api, type AppNotification } from '@/lib/api';
import { t } from '@/i18n';

// How long ago something happened, in a few friendly words.
function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return t('time.now');
  if (minutes < 60) return t('time.minutes', { n: minutes });
  if (minutes < 1440) return t('time.hours', { n: Math.round(minutes / 60) });
  return t('time.days', { n: Math.round(minutes / 1440) });
}

const ICONS = {
  request_received: 'mail-unread-outline',
  request_accepted: 'checkmark-circle-outline',
  request_declined: 'close-circle-outline',
  request_cancelled: 'remove-circle-outline',
  consultation_scheduled: 'calendar-outline',
  consultation_completed: 'ribbon-outline',
  payment_confirmed: 'checkmark-circle-outline',
  message_received: 'mail-unread-outline',
} as const;

// The notification list. Opening it marks everything as read, but the dots stay for this visit so the
// person can see which ones were new.
export default function Notifications() {
  const { colors, radius, space, type } = useTheme();
  const { token, user } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[] | null>(null);

  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  // Fetch failure and read acknowledgement failure have different recovery paths.
  const reload = useCallback(async () => {
    if (!token) return;
    setFailed(false);
    setLoading(true);
    try {
      const result = await api.getNotifications(token);
      setItems(result.notifications);
      if (result.unread > 0) {
        try {
          await api.markNotificationsRead(token);
          setUnread(0);
        } catch { setFailed(true); }
      }
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { void Promise.resolve().then(reload); }, [reload]);

  return (
    <TabScreen title={t('notif.title')} back>
      {failed ? <View style={{ gap: space.md }}><Text accessibilityRole="alert" style={[type.body, { color: colors.danger }]}>{t('common.genericError')}</Text><Button label={t('common.retry')} onPress={() => void reload()} disabled={loading} /></View> : null}
      {items === null && loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : items === null ? null : items.length === 0 && !failed ? (
        <EmptyState icon="notifications-outline" title={t('notif.emptyTitle')} body={t('notif.emptyBody')} />
      ) : (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
          {items.map((n, index) => {
            const unreadNow = n.readAt === null;
            const kind = n.type.replace('request_', '').replace('consultation_', '') as 'received' | 'accepted' | 'declined' | 'cancelled' | 'scheduled' | 'completed';
            const message = t(`notif.${kind}`, { actor: n.actorName });
            const about = n.needTitle ? t('notif.about', { need: n.needTitle }) : '';
            const destination = n.type === 'message_received'
              ? `/messages/${n.requestId}`
              : `/dashboard/${user?.role === 'professional' ? 'professional' : 'owner'}/${['request_accepted', 'consultation_scheduled', 'consultation_completed', 'payment_confirmed'].includes(n.type) ? 'consultations' : 'requests'}?requestId=${encodeURIComponent(n.requestId)}`;
            return (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                accessibilityLabel={[message, about, ago(n.createdAt)].filter(Boolean).join('. ')}
                onPress={() => router.push(destination as Href)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 64, backgroundColor: unreadNow ? colors.blueSoft : colors.surface, borderBottomWidth: index === items.length - 1 ? 0 : 1, borderBottomColor: colors.border, opacity: pressed ? 0.72 : 1 })}
              >
                <Icon name={ICONS[n.type]} size={20} color={n.type === 'request_declined' ? colors.danger : colors.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.body, { color: colors.text, fontFamily: unreadNow ? 'DMSans_700Bold' : 'DMSans_500Medium' }]}>{message}</Text>
                  {about ? <Text style={[type.caption, { color: colors.muted, fontFamily: 'DMSans_400Regular' }]}>{about}</Text> : null}
                  <Text style={[type.caption, { color: colors.muted, fontFamily: 'DMSans_500Medium' }]}>{ago(n.createdAt)}</Text>
                </View>
                {unreadNow ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginTop: 6 }} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </TabScreen>
  );
}
