import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { RecoveryState } from '@/components/recovery-state';
import { Screen } from '@/components/screen';
import { useSession } from '@/features/auth/session-provider';
import { OwnerOnboardingFlow } from '@/features/onboarding-owner/owner-onboarding';
import { ProfessionalOnboardingFlow } from '@/features/onboarding-pro/professional-onboarding';
import { api, classifyApiFailure, type ApiFailureKind } from '@/lib/api';

// Edit profile: the same steps as onboarding, filled in with the saved answers. Saving goes back.
export default function EditProfile() {
  const router = useRouter();
  const { token, user } = useSession();
  const [initial, setInitial] = useState<Record<string, unknown> | null>(null);

  const [failure, setFailure] = useState<ApiFailureKind | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!token) return;
    setFailure(null);
    setLoading(true);
    try { setInitial((await api.getProfile(token)).data); }
    catch (error) { setFailure(classifyApiFailure(error)); }
    finally { setLoading(false); }
  }, [token]);

  // Load the saved answers to start from.
  useEffect(() => {
    void load();
  }, [load]);

  if (!initial) {
    return (
      <Screen>
        {failure ? <RecoveryState kind={failure} onRetry={() => void load()} retrying={loading} /> : <ActivityIndicator />}
      </Screen>
    );
  }
  return user?.role === 'owner' ? (
    <OwnerOnboardingFlow initial={initial} onComplete={() => router.back()} />
  ) : (
    <ProfessionalOnboardingFlow initial={initial} onComplete={() => router.back()} />
  );
}
