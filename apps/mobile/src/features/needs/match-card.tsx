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

// Discovery previews keep the profile and request together, with one match explanation.
export function ExpertResultCard({ match, needId, onSaved }: {
  match: Match;
  needId?: string;
  onSaved: (saved: boolean) => void;
}) {
  const { colors, radius, space, type } = useTheme();
  const router = useRouter();
  const status = match.requestStatus;
  const openRequest = status === 'accepted' || status === 'pending';
  const location = placeLine(match);
  const reason = match.reasons[0];

  function openProfile() {
    router.push({ pathname: '/professionals/[id]', params: { id: match.id, ...(needId ? { needId } : {}) } });
  }

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.xs }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('interest.viewProfile', { name: match.name })} onPress={openProfile}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: space.md, opacity: pressed ? 0.72 : 1 })}>
          <Avatar name={match.name} url={match.photoUrl} size={48} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text numberOfLines={2} style={[type.title, { color: colors.text }]}>{match.name}</Text>
            {match.headline ? <Text numberOfLines={2} style={[type.body, { color: colors.muted }]}>{match.headline}</Text> : null}
            {location ? <Text numberOfLines={1} style={[type.caption, { color: colors.muted }]}>{location}</Text> : null}
          </View>
        </Pressable>
        <SaveButton professionalId={match.id} saved={Boolean(match.saved)} onSaved={onSaved} />
      </View>
      {reason ? <Text numberOfLines={2} style={[type.caption, { color: colors.muted }]}>{reasonText(match, reason)}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm,
        borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm }}>
        {match.score > 0 ? (
          <View style={{ borderRadius: radius.pill, backgroundColor: colors.greenSoft, paddingHorizontal: space.md, paddingVertical: space.xs }}>
            <Text style={[type.caption, { color: colors.accentText }]}>{t('match.percent', { score: match.score })}</Text>
          </View>
        ) : null}
        {openRequest ? (
          <Text style={[type.caption, { color: colors.primary, marginLeft: 'auto' }]}>{t(`status.${status}`)}</Text>
        ) : (
          <View style={{ marginLeft: 'auto', maxWidth: '100%' }}>
            <Button label={t(needId ? 'request.send' : 'owner.viewProfile')} variant="secondary" small onPress={openProfile} />
          </View>
        )}
      </View>
    </Card>
  );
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
