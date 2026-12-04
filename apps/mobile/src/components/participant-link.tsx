import type { Href } from 'expo-router';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { t } from '@/i18n';
import type { RequestItem } from '@/lib/api';

export function participantProfile(item: RequestItem, role: 'owner' | 'professional'): Href | undefined {
  if (role === 'owner' && item.professional?.id) {
    return { pathname: '/professionals/[id]', params: { id: item.professional.id } };
  }
  if (role === 'professional' && item.owner?.id) {
    return `/businesses/${encodeURIComponent(item.owner.id)}?requestId=${encodeURIComponent(item.id)}` as Href;
  }
}

export function ParticipantLink({ href, name, children }: { href?: Href; name: string; children: ReactNode }) {
  const router = useRouter();
  if (!href) return <View style={{ flex: 1, minWidth: 0 }}>{children}</View>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t('interest.viewProfile', { name })}
      onPress={() => router.push(href)} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', flex: 1, minWidth: 0, opacity: pressed ? 0.7 : 1 })}>
      {children}
    </Pressable>
  );
}
