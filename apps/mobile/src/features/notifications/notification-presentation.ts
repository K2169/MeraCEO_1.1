import type { Href } from 'expo-router';

import type { IconName } from '@/components/icon';
import { t } from '@/i18n';
import type { AppNotification, Role } from '@/lib/api';

const notificationIcons: Record<AppNotification['type'], IconName> = {
  request_received: 'mail-unread-outline',
  request_accepted: 'checkmark-circle-outline',
  request_declined: 'close-circle-outline',
  request_cancelled: 'remove-circle-outline',
  consultation_scheduled: 'calendar-outline',
  consultation_completed: 'ribbon-outline',
  payment_confirmed: 'checkmark-circle-outline',
  message_received: 'mail-unread-outline',
  interest_received: 'mail-unread-outline',
  interest_accepted: 'checkmark-circle-outline',
  interest_declined: 'close-circle-outline',
};

export function notificationPresentation(item: AppNotification, role: Role) {
  const interest = item.type.startsWith('interest_');
  const consultation = ['request_accepted', 'consultation_scheduled', 'consultation_completed', 'payment_confirmed'].includes(item.type);
  const kind = item.type.replace(/^(request_|consultation_)/, '');
  const id = encodeURIComponent(item.requestId);
  return {
    icon: notificationIcons[item.type],
    title: t(`notif.${kind}`, { actor: item.actorName }),
    detail: item.needTitle,
    href: (item.type === 'message_received' ? `/messages/${id}`
      : `/dashboard/${role}/requests?${interest ? 'interestId' : 'requestId'}=${id}${interest ? '&section=proposals' : consultation ? '&section=consultations' : ''}`) as Href,
  };
}
