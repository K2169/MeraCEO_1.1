import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { placeLine } from '@/features/onboarding/wizard-utils';
import { t } from '@/i18n';
import { api, ApiError, classifyApiFailure, type ApiFailureKind, type BusinessProfile } from '@/lib/api';

export default function BusinessProfileScreen() {
  const { id, needId, requestId } = useLocalSearchParams<{ id: string; needId?: string; requestId?: string }>();
  const { token } = useSession();
  const { colors, type, space } = useTheme();
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [failure, setFailure] = useState<'unavailable' | ApiFailureKind | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token || !id) return;
    let active = true;
    api.getBusiness(token, id, { needId, requestId }).then(({ business }) => {
      if (active) { setProfile(business); setFailure(null); }
    }).catch((error: unknown) => {
      if (active) setFailure(error instanceof ApiError && error.status === 404 ? 'unavailable' : classifyApiFailure(error));
    });
    return () => { active = false; };
  }, [token, id, needId, requestId, attempt]);

  return (
    <TabScreen title={t('business.profile')} back>
      {profile ? (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
            <Avatar name={profile.name} url={profile.photoUrl} size={52} icon="business" />
            <View style={{ flex: 1, gap: space.xs }}>
              <Text style={[type.title, { color: colors.text }]}>{profile.name}</Text>
              <Text style={[type.caption, { color: colors.muted }]}>
                {placeLine({ city: profile.city, state: profile.state ?? undefined, country: profile.country })}
              </Text>
            </View>
          </View>
          <Text style={[type.caption, { color: colors.muted }]}>{t(`industry.${profile.industry}`)}</Text>
          {profile.description ? <Text selectable style={[type.body, { color: colors.text }]}>{profile.description}</Text> : null}
        </>
      ) : failure ? (
        failure === 'unavailable'
          ? <Text accessibilityRole="alert" style={[type.body, { color: colors.muted }]}>{t('business.unavailable')}</Text>
          : <RecoveryState kind={failure} onRetry={() => { setFailure(null); setAttempt((current) => current + 1); }} />
      ) : <Text accessibilityLiveRegion="polite" style={[type.body, { color: colors.muted }]}>{t('common.loading')}</Text>}
    </TabScreen>
  );
}
