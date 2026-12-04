import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button } from '@/components/button';
import { RecoveryState } from '@/components/recovery-state';
import { SharmajiHero } from '@/components/sharmaji-hero';
import { TabScreen } from '@/components/tab-screen';
import { DashboardSummary } from '@/features/dashboard/dashboard-summary';
import { OwnerHomeExplainerClip } from '@/features/dashboard/owner-explainer-clips';
import { BellButton } from '@/features/notifications/bell-button';
import { useSession } from '@/features/auth/session-provider';
import { api, classifyApiFailure, type ApiFailureKind } from '@/lib/api';
import { t } from '@/i18n';

// Owner dashboard: show real activity counts and direct paths to the next useful actions.
export default function OwnerDashboard() {
  const { token } = useSession();
  const [openNeeds, setOpenNeeds] = useState<number | undefined>();
  const [needsFailure, setNeedsFailure] = useState<ApiFailureKind | null>(null);
  const [needsLoading, setNeedsLoading] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

  // Load the owner's active needs for the dashboard count.
  const loadNeeds = useCallback(async () => {
    if (!token) return;
    setNeedsFailure(null);
    setNeedsLoading(true);
    try {
      const result = await api.getNeeds(token);
      setOpenNeeds(result.needs.filter((need) => need.status === 'open').length);
    } catch (error) { setNeedsFailure(classifyApiFailure(error)); }
    finally { setNeedsLoading(false); }
  }, [token]);

  useFocusEffect(useCallback(() => { void loadNeeds(); }, [loadNeeds]));

  return (
    <TabScreen title={t('dashboard.homeOwner')} actions={<BellButton />}>
      <SharmajiHero role="owner" title={t('dashboard.yourBusiness')} />
      {needsFailure ? <RecoveryState kind={needsFailure} compact onRetry={() => void loadNeeds()} retrying={needsLoading} /> : null}
      <DashboardSummary role="owner" openNeeds={openNeeds} />
      <Button variant="ghost" label={t(showVideo ? 'dashboard.hideGuide' : 'dashboard.watchGuide')} onPress={() => setShowVideo((current) => !current)} />
      {showVideo ? <OwnerHomeExplainerClip onDismiss={() => setShowVideo(false)} /> : null}
    </TabScreen>
  );
}
