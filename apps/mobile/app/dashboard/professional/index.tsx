import { professionalOnboardingSchema } from '@meraceo/shared';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { RecoveryState } from '@/components/recovery-state';
import { SharmajiHero } from '@/components/sharmaji-hero';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { DashboardSummary } from '@/features/dashboard/dashboard-summary';
import { DashboardVideo } from '@/features/dashboard/dashboard-video';
import { BellButton } from '@/features/notifications/bell-button';
import { api, classifyApiFailure, type ApiFailureKind } from '@/lib/api';
import { t } from '@/i18n';

// Professional home: real request activity, profile readiness, and review status.
export default function ProfessionalDashboard() {
  const { colors, radius, space, type } = useTheme();
  const { token, user } = useSession();
  const router = useRouter();
  const [profileReady, setProfileReady] = useState<boolean | null>(null);
  const [profileFailure, setProfileFailure] = useState<ApiFailureKind | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!token) return;
    setProfileFailure(null);
    setProfileLoading(true);
    try {
      const result = await api.getProfile(token);
      setProfileReady(professionalOnboardingSchema.safeParse(result.data).success);
    } catch (error) { setProfileFailure(classifyApiFailure(error)); }
    finally { setProfileLoading(false); }
  }, [token]);

  useFocusEffect(useCallback(() => { void loadProfile(); }, [loadProfile]));

  return (
    <TabScreen title={t('dashboard.homeProfessional')} actions={
      <>
        <Pressable accessibilityRole="button" accessibilityLabel={t('insights.title')} onPress={() => router.push('/dashboard/professional/insights' as Href)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          <Icon name="trending-up" size={18} color={colors.primary} />
          <Text style={[type.caption, { color: colors.primary }]}>{t('insights.title')}</Text>
        </Pressable>
        <BellButton />
      </>
    }>
      <SharmajiHero role="professional" title={t('dashboard.yourPractice')} />
      {profileFailure ? (
        <RecoveryState compact kind={profileFailure} onRetry={() => void loadProfile()} retrying={profileLoading} />
      ) : profileReady === false ? (
        <Card tint="blue">
          <Text style={[type.heading, { color: colors.text }]}>{t('profile.incomplete')}</Text>
          <Button label={t('account.editProfile')} onPress={() => router.push('/account/edit' as Href)} />
        </Card>
      ) : profileReady === true ? (
        <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.greenSoft }}>
          <Icon name="checkmark-circle-outline" size={18} color={colors.accentText} />
          <Text style={[type.footnote, { color: colors.accentText }]}>{t('profile.ready')}</Text>
        </View>
      ) : null}

      {user?.moderation === 'pending_review' ? (
        <Card tint="green">
          <Text style={[type.heading, { color: colors.text }]}>{t('pro.pendingTitle')}</Text>
          <Text style={[type.body, { color: colors.muted }]}>{t('pro.pendingBody')}</Text>
        </Card>
      ) : null}

      <DashboardSummary role="professional" />
      <Button variant="ghost" label={t(showVideo ? 'dashboard.hideGuide' : 'dashboard.watchGuide')} onPress={() => setShowVideo((current) => !current)} />
      {showVideo ? <DashboardVideo /> : null}
    </TabScreen>
  );
}
