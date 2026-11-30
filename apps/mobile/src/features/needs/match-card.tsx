import { type Href, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { SaveButton } from './save-button';
import { useTheme } from '@/components/use-theme';
import { type Match, type RequestStatus } from '@/lib/api';
import { placeLine } from '@/features/onboarding/wizard-utils';
import { t } from '@/i18n';

// Turns each match reason into a short sentence the owner can read.
function reasonText(match: Match, reason: Match['reasons'][number]): string {
  if (reason === 'expertise') return t('match.reasonExpertise', { areas: match.matchedExpertise.map((id) => t(`expertise.${id}`)).join(', ') });
  if (reason === 'industry') return t('match.reasonIndustry');
  if (reason === 'budget') return t('match.reasonBudget');
  if (reason === 'business_profile') return t('match.reasonBusinessProfile');
  return t('match.reasonFormat');
}

// One professional ranked for a need: name, headline, where they are, the score and why they match.
// Without a need there is nothing to send a request about, so the Send button is left out.
export function MatchCard({ match, needId }: { match: Match; needId?: string }) {
  const { colors, radius, space, type } = useTheme();
  const router = useRouter();
  // Status of the request for this person: starts from the server value and changes after sending.
  const status: RequestStatus | null = match.requestStatus;

  // A request that is still open (waiting or accepted) replaces the button with its status.
  const hasOpenRequest = status === 'pending' || status === 'accepted';
  return (
    <Card>
      {/* Top: photo, then the name with the headline under it */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable accessibilityRole="button" onPress={() => router.push(`/professionals/${match.id}` as Href)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={match.name} url={match.photoUrl} size={44} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[type.heading, { color: colors.text }]}>{match.name}</Text>
            <Text numberOfLines={2} style={[type.body, { color: colors.muted }]}>{match.headline}</Text>
          </View>
        </Pressable>
        <View style={{ marginRight: -8 }}>
          <SaveButton professionalId={match.id} saved={!!match.saved} />
        </View>
      </View>

      {/* Place, with a small pin */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
        <Icon name="location-outline" size={15} color={colors.muted} />
        <Text style={[type.caption, { color: colors.muted, fontFamily: 'DMSans_500Medium' }]}>{placeLine(match)}</Text>
      </View>

      {/* Why they match, as small tags */}
      {match.reasons.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs }}>
          {match.reasons.map((reason) => (
            <View key={reason} style={{ backgroundColor: colors.blueSoft, borderRadius: radius.pill, paddingHorizontal: space.md - 2, paddingVertical: 4 }}>
              <Text style={[type.caption, { color: colors.primary, fontFamily: 'DMSans_600SemiBold' }]}>{reasonText(match, reason)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Footer: a thin line, the match score on the left, the request status or Send button on the right */}
      {needId || match.score > 0 ? (
        <View style={{ marginTop: space.sm, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {match.score > 0 ? (
            <View style={{ backgroundColor: colors.greenSoft, borderRadius: radius.pill, paddingHorizontal: space.md - 2, paddingVertical: 3 }}>
              <Text style={[type.caption, { color: colors.accentText }]}>{t('match.percent', { score: match.score })}</Text>
            </View>
          ) : <View />}
          {needId ? (
            hasOpenRequest ? (
              <View style={{ backgroundColor: colors.blueSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs }}>
                <Text style={[type.caption, { color: colors.primary }]}>{t(`status.${status}`)}</Text>
              </View>
            ) : (
              <Button label={t('request.send')} onPress={() => router.push(`/professionals/${match.id}?needId=${needId}` as Href)} small />
            )
          ) : null}
        </View>
      ) : null}

    </Card>
  );
}
