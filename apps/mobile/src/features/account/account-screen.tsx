import { ownerRegistrationSchema, professionalRegistrationSchema } from '@meraceo/shared';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { placeLine } from '@/features/onboarding/wizard-utils';
import { api, classifyApiFailure, type ApiFailureKind } from '@/lib/api';
import { usePhoto } from './use-photo';
import { t } from '@/i18n';

type Profile = Record<string, unknown>;

const avatarSize = 84;
const ringSize = avatarSize + 6;
const ringRadius = (ringSize - 3) / 2;
const ringLength = 2 * Math.PI * ringRadius;

// One label and value line inside the Details card.
function DetailRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const { colors, space, type } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, paddingVertical: space.md - 2, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
      <Text style={[type.body, { color: colors.muted }]}>{label}</Text>
      <Text style={[type.body, { color: colors.text, fontFamily: 'DMSans_500Medium', flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

// A white section card with a small title, like the sections on a professional network profile.
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, radius, space, type } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.sm }}>
      <Text style={[type.heading, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

// Small rounded tags (expertise, skills).
function Tags({ items }: { items: string[] }) {
  const { colors, radius, space, type } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {items.map((item) => (
        <View key={item} style={{ backgroundColor: colors.blueSoft, borderRadius: radius.pill, paddingHorizontal: space.md - 2, paddingVertical: 4 }}>
          <Text style={[type.caption, { color: colors.primary }]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

// The last tab of each home: the person's own profile, shown the way others see it. Owners see "Account",
// professionals see "Profile". Settings (privacy, data, sign out) live behind the gear in the top right.
export function AccountScreen() {
  const { colors, radius, space, type } = useTheme();
  const router = useRouter();
  const { user, token } = useSession();
  const isOwner = user?.role === 'owner';
  const [profile, setProfile] = useState<Profile | null>(null);
  const photo = usePhoto();
  const [activity, setActivity] = useState<{ consultations: number; connected: number; openNeeds: number; saved: number } | null>(null);
  const [activityFailure, setActivityFailure] = useState<ApiFailureKind | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  // A failed count request is not an empty account; preserve prior values and expose retry.
  const reloadActivity = useCallback(async () => {
    if (!token || !isOwner) return;
    setActivityLoading(true);
    setActivityFailure(null);
    try {
      const [requests, needs, saved] = await Promise.all([
        api.getRequests(token), api.getNeeds(token), api.searchProfessionals(token, { saved: 'true' }),
      ]);
      const consultations = requests.requests.filter((request) => request.status === 'accepted' || request.status === 'completed');
      setActivity({
        consultations: consultations.length,
        connected: new Set(consultations.map((request) => request.professional?.id).filter(Boolean)).size,
        openNeeds: needs.needs.filter((need) => need.status === 'open').length,
        saved: saved.professionals.length,
      });
    } catch (error) { setActivityFailure(classifyApiFailure(error)); }
    finally { setActivityLoading(false); }
  }, [token, isOwner]);
  useFocusEffect(useCallback(() => { void reloadActivity(); }, [reloadActivity]));

  const [failure, setFailure] = useState<ApiFailureKind | null>(null);
  const [loading, setLoading] = useState(false);
  // Refresh after profile editing; keep old data visible during recoverable failures.
  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setProfile((await api.getProfile(token)).data);
      setFailure(null);
    }
    catch (error) { setFailure(classifyApiFailure(error)); }
    finally { setLoading(false); }
  }, [token]);
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  const str = (key: string) => (typeof profile?.[key] === 'string' ? (profile[key] as string) : '');
  const list = (key: string) => (Array.isArray(profile?.[key]) ? (profile[key] as string[]) : []);
  const name = (isOwner ? str('ownerName') : str('name')) || user?.name || '';
  const place = profile ? placeLine({ city: str('city'), state: str('state') || undefined, country: str('country') }) : '';
  const headline = isOwner ? [str('designation'), str('businessName')].filter(Boolean).join(' at ') : str('headline');
  const review = user?.moderation;
  const reviewLabel = review === 'approved' ? t('account.reviewApproved') : review === 'hidden' ? t('account.reviewHidden') : t('account.reviewPending');

  // The Details card rows: only the ones the person has filled in.
  const details: { label: string; value: string }[] = isOwner
    ? [
        { label: t('profile.industry'), value: str('industry') ? t(`industry.${str('industry')}`) : '' },
        { label: t('owner.businessType'), value: str('businessType') ? t(`opt.businessType.${str('businessType')}`) : '' },
        { label: t('owner.revenue'), value: str('revenue') ? t(`opt.revenue.${str('revenue')}`) : '' },
        { label: t('owner.teamSize'), value: str('teamSize') ? t(`opt.teamSize.${str('teamSize')}`) : '' },
        { label: t('profile.established'), value: profile?.yearEstablished ? String(profile.yearEstablished) : '' },
        { label: t('profile.website'), value: str('website') },
      ]
    : [
        { label: t('profile.role'), value: [str('designation'), str('company')].filter(Boolean).join(', ') },
        { label: t('profile.years'), value: profile?.yearsExperience !== undefined ? `${profile.yearsExperience} ${t('profile.yearsUnit')}` : '' },
        { label: t('profile.employment'), value: str('employmentType') ? t(`opt.employment.${str('employmentType')}`) : '' },
        { label: t('profile.industry'), value: str('industry') ? t(`industry.${str('industry')}`) : '' },
        { label: t('profile.fee'), value: str('feeBand') ? t(`fee.${str('feeBand')}`) : '' },
        { label: t('profile.formats'), value: list('formats').map((f) => t(`format.${f}`)).join(', ') },
      ];
  const shownDetails = details.filter((d) => d.value);
  const about = isOwner ? str('description') : str('experience');
  const readinessSchema = isOwner ? ownerRegistrationSchema : professionalRegistrationSchema;
  const readinessIssues = profile ? readinessSchema.safeParse(profile).error?.issues ?? [] : [];
  const incompleteFields = new Set(readinessIssues.map((issue) => String(issue.path[0])));
  const completeFields = incompleteFields.size
    ? Object.entries(readinessSchema.innerType().shape)
        .filter(([key, field]) => !incompleteFields.has(key) && !field.isOptional()).length
    : 0;
  const progress = incompleteFields.size
    ? Math.floor(100 * completeFields / (completeFields + incompleteFields.size))
    : null;
  const groupReady = (fields: string[]) => Boolean(profile) && fields.every((field) => !incompleteFields.has(field));
  const readiness = [
    { label: t('profile.businessReady'), ready: groupReady(['businessName', 'description', 'industry', 'businessType', 'registrationType', 'country', 'state', 'city', 'revenue', 'teamSize', 'website']) },
    { label: t('profile.ownerReady'), ready: groupReady(['ownerName', 'designation', 'yearsInBusiness', 'ownerBio', 'phone', 'linkedin', 'qualification']) },
    { label: t('profile.needsReady'), ready: groupReady(['needTitle', 'challenge', 'needTimeline', 'needExpertise', 'goals', 'budgetBand', 'supportBudgets', 'preferredFormat']) },
  ];
  const activityLinks = activity ? [
    { label: t('consultations.title'), count: activity.consultations, href: '/dashboard/owner/consultations' },
    { label: t('profile.connectedExperts'), count: activity.connected, href: '/dashboard/owner/consultations' },
    { label: t('profile.openNeeds'), count: activity.openNeeds, href: '/dashboard/owner/requests' },
    { label: t('profile.savedExperts'), count: activity.saved, href: '/dashboard/owner/discover?saved=true' },
  ] : [];

  return (
    <TabScreen
      title={isOwner ? t('tab.account') : t('tab.profile')}
      actions={
        <Pressable accessibilityRole="button" accessibilityLabel={t('profile.openSettings')} onPress={() => router.push('/settings' as Href)} hitSlop={10} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="settings-outline" size={22} color={colors.text} />
        </Pressable>
      }
    >
      {/* Header card: a colour band, the photo overlapping its edge, name, headline, place, status and actions */}
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
        <View style={{ height: 76, backgroundColor: colors.blueSoft }}>
          {loading && !profile ? (
            <ActivityIndicator accessibilityLabel={t('common.loading')} color={colors.primary} style={{ position: 'absolute', top: space.md, right: space.md }} />
          ) : null}
        </View>
        <View style={{ padding: space.lg, paddingTop: 0, gap: space.xs }}>
          <View style={{ marginTop: -40, marginBottom: space.xs, flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t(isOwner ? 'photo.changeLogo' : 'photo.change')} onPress={photo.pick} disabled={photo.busy}>
              <View style={{ borderRadius: ringSize / 2, borderWidth: 3, borderColor: colors.surface }}>
                <Avatar name={name} url={user?.photoUrl} size={avatarSize} icon={isOwner ? 'business' : 'person'} />
              </View>
              {progress !== null ? (
                <Svg width={ringSize} height={ringSize} pointerEvents="none" accessible={false} style={{ position: 'absolute', top: 0, left: 0 }}>
                  <Circle cx={ringSize / 2} cy={ringSize / 2} r={ringRadius} fill="none" stroke={colors.border} strokeWidth={3} />
                  {progress > 0 ? (
                    <Circle cx={ringSize / 2} cy={ringSize / 2} r={ringRadius} fill="none" stroke={colors.primary} strokeWidth={3}
                      strokeDasharray={ringLength} strokeDashoffset={ringLength * (1 - progress / 100)} strokeLinecap="round"
                      rotation={-90} originX={ringSize / 2} originY={ringSize / 2} />
                  ) : null}
                </Svg>
              ) : null}
              <View style={{ position: 'absolute', right: 0, bottom: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={photo.busy ? 'cloud-upload' : 'camera'} size={13} color={colors.primaryText} />
              </View>
            </Pressable>
            {progress !== null ? (
              <Text style={[type.caption, { color: colors.primary, flexShrink: 1, paddingBottom: space.xs }]}>
                {t('profile.completionPercent', { percent: progress })}
              </Text>
            ) : null}
          </View>
          <Text numberOfLines={2} style={[type.title, { color: colors.text }]}>{name}</Text>
          {headline ? <Text numberOfLines={2} style={[type.body, { color: colors.text }]}>{headline}</Text> : null}
          {place ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
              <Icon name="location-outline" size={15} color={colors.muted} />
              <Text style={[type.caption, { color: colors.muted, fontFamily: 'DMSans_500Medium' }]}>{place}</Text>
            </View>
          ) : null}
          {!isOwner && review ? (
            <View style={{ alignSelf: 'flex-start', backgroundColor: review === 'approved' ? colors.greenSoft : colors.blueSoft, borderRadius: radius.pill, paddingHorizontal: space.md - 2, paddingVertical: 3, marginTop: space.xs }}>
              <Text style={[type.caption, { color: review === 'approved' ? colors.accentText : colors.primary }]}>{reviewLabel}</Text>
            </View>
          ) : null}
          <View style={{ marginTop: space.md, flexDirection: 'row', gap: space.sm }}>
            <Button label={t('account.editProfile')} variant="secondary" small onPress={() => router.push('/account/edit' as Href)} />
            {user?.photoUrl ? <Button label={t(isOwner ? 'photo.removeLogo' : 'photo.remove')} variant="secondary" small onPress={photo.remove} /> : null}
          </View>
          {photo.failed ? <Text style={[type.caption, { color: colors.danger }]}>{t('photo.failed')}</Text> : null}
        </View>
      </View>
      {failure ? <RecoveryState compact kind={failure} onRetry={() => void reload()} retrying={loading} /> : null}

      {isOwner ? <>
        <Section title={t('profile.activity')}>
          {activityLoading && !activity ? <ActivityIndicator color={colors.primary} accessibilityLabel={t('common.loading')} /> : null}
          {activityLinks.map((item) => (
            <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`${item.label}: ${item.count}`} onPress={() => router.push(item.href as Href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, opacity: pressed ? 0.68 : 1 })}>
              <Text style={[type.body, { color: colors.text, flex: 1 }]}>{item.label}</Text>
              <Text style={[type.heading, { color: colors.primary }]}>{item.count}</Text>
              <Icon name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          ))}
          {activityFailure ? <RecoveryState compact kind={activityFailure} onRetry={() => void reloadActivity()} retrying={activityLoading} /> : null}
        </Section>
        {profile ? <Section title={t('profile.readiness')}>
          {readiness.map((item) => <View key={item.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs }}>
            <Icon name={item.ready ? 'checkmark' : 'information-circle-outline'} size={20} color={item.ready ? colors.accentText : colors.muted} />
            <Text style={[type.body, { color: colors.text, flex: 1 }]}>{item.label}</Text>
            {!item.ready ? <Text style={[type.caption, { color: colors.muted }]}>{t('profile.needsAttention')}</Text> : null}
          </View>)}
          <Button label={t('account.editProfile')} variant="secondary" onPress={() => router.push('/account/edit' as Href)} />
        </Section> : null}
        {str('ownerBio') ? <Section title={t('owner.bio')}><Text style={[type.body, { color: colors.text }]}>{str('ownerBio')}</Text></Section> : null}
        {list('needExpertise').length ? <Section title={t('owner.needExpertise')}><Tags items={list('needExpertise').map((area) => t(`expertise.${area}`))} /></Section> : null}
      </> : null}

      {about ? (
        <Section title={t('profile.about')}>
          <Text style={[type.body, { color: colors.text }]}>{about}</Text>
        </Section>
      ) : null}

      {!isOwner && list('expertise').length > 0 ? (
        <Section title={t('profile.expertise')}>
          <Tags items={list('expertise').map((id) => t(`expertise.${id}`))} />
        </Section>
      ) : null}

      {shownDetails.length > 0 ? (
        <Section title={t('profile.details')}>
          <View>
            {shownDetails.map((d, i) => (
              <DetailRow key={d.label} label={d.label} value={d.value} last={i === shownDetails.length - 1} />
            ))}
          </View>
        </Section>
      ) : null}

      {!isOwner && list('skills').length > 0 ? (
        <Section title={t('profile.skills')}>
          <Tags items={list('skills')} />
        </Section>
      ) : null}
    </TabScreen>
  );
}
