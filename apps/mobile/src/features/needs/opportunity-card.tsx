import { type Href, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { PressSurface } from '@/components/press-surface';
import { Button } from '@/components/button';
import { useTheme } from '@/components/use-theme';
import { OpportunityInterestSheet } from '@/features/needs/opportunity-interest-sheet';
import { placeLine } from '@/features/onboarding/wizard-utils';
import { useState } from 'react';
import type { Opportunity, RequestStatus } from '@/lib/api';
import { t } from '@/i18n';

// One open business need in a professional's feed: what it is, who posted it, and how well it fits.
export function OpportunityCard({ item }: { item: Opportunity }) {
  const { colors, radius, space, type } = useTheme();
  const router = useRouter();
  const [submittedInterest, setSubmittedInterest] = useState(item.interest);
  const interest = item.interest ?? submittedInterest;
  const [composing, setComposing] = useState(false);
  const place = placeLine({ city: item.business.city, state: item.business.state ?? undefined, country: item.business.country });
  return (
    <View style={{ gap: space.xs }}>
      <PressSurface
      face={colors.surface}
      borderColor={colors.border}
      radius={radius.lg}
      onPress={() => router.push(`/opportunities/${item.id}` as Href)}
      style={{ padding: space.lg, gap: space.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
        <Avatar name={item.business.name} url={item.business.photoUrl} size={44} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={[type.heading, { color: colors.text }]}>{item.title}</Text>
          <Text style={[type.caption, { color: colors.muted }]}>
            {t('opp.business', { business: item.business.name, place })}
          </Text>
        </View>
        <View style={{ backgroundColor: colors.greenSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs }}>
          <Text style={[type.caption, { color: colors.accentText }]}>{t('match.percent', { score: item.score })}</Text>
        </View>
        <Icon name="chevron-forward" size={18} color={colors.muted} />
      </View>
      <Text style={[type.body, { color: colors.text }]}>{item.challenge}</Text>
      <Text style={[type.caption, { color: colors.muted }]}>{item.expertise.map((id) => t(`expertise.${id}`)).join(', ')}</Text>
      </PressSurface>
      {item.business.id ? (
        <Pressable accessibilityRole="link" accessibilityLabel={t('interest.viewProfile', { name: item.business.name })}
          onPress={() => router.push(`/businesses/${encodeURIComponent(item.business.id!)}?needId=${encodeURIComponent(item.id)}` as Href)}
          style={{ minHeight: 44, paddingHorizontal: space.md, justifyContent: 'center' }}>
          <Text style={[type.footnote, { color: colors.primary }]}>{t('interest.viewProfile', { name: item.business.name })}</Text>
        </Pressable>
      ) : null}
      {interest ? (
        <View style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: space.md }}>
          <Text style={[type.caption, { color: interest.status === 'accepted' ? colors.accentText : colors.muted }]}>{t(`interest.${interest.status}`)}</Text>
        </View>
      ) : (
        <Button small label={t('interest.express')} onPress={() => setComposing(true)} />
      )}
      <OpportunityInterestSheet needId={item.id} title={item.title} visible={composing} onClose={() => setComposing(false)}
        onSubmitted={(next: { id: string; status: RequestStatus }) => setSubmittedInterest(next)} />
    </View>
  );
}
