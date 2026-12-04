import type { Href } from 'expo-router';

import { AppTabs } from '@/components/app-tabs';
import { t } from '@/i18n';

// Activity contains requests and consultations. The hidden consultation route preserves existing deep links.
export default function OwnerTabs() {
  return (
    <AppTabs
      items={[
        { name: 'index', href: '/dashboard/owner', label: t('tab.home'), icon: 'home-outline' },
        { name: 'discover', href: '/dashboard/owner/discover' as Href, label: t('tab.discover'), icon: 'compass-outline' },
        { name: 'requests', href: '/dashboard/owner/requests', label: t('tab.activity'), icon: 'calendar-outline' },
        { name: 'account', href: '/dashboard/owner/account', label: t('tab.account'), icon: 'person-outline' },
      ]}
      hiddenItems={[{ name: 'consultations', href: '/dashboard/owner/consultations' }]}
    />
  );
}
