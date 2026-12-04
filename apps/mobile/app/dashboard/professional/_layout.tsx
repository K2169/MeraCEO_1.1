import type { Href } from 'expo-router';

import { AppTabs } from '@/components/app-tabs';
import { t } from '@/i18n';

// Activity contains requests and consultations. The hidden consultation route preserves existing deep links.
export default function ProfessionalTabs() {
  return (
    <AppTabs
      items={[
        { name: 'index', href: '/dashboard/professional', label: t('tab.home'), icon: 'home-outline' },
        { name: 'opportunities', href: '/dashboard/professional/opportunities' as Href, label: t('tab.opportunities'), icon: 'briefcase-outline' },
        { name: 'requests', href: '/dashboard/professional/requests', label: t('tab.activity'), icon: 'calendar-outline' },
        { name: 'account', href: '/dashboard/professional/account', label: t('tab.profile'), icon: 'person-circle-outline' },
      ]}
      hiddenItems={[{ name: 'consultations', href: '/dashboard/professional/consultations' }, { name: 'insights', href: '/dashboard/professional/insights' as Href }]}
    />
  );
}
