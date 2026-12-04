import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { api, classifyApiFailure, type ApiFailureKind } from '@/lib/api';
import { touchFeedback } from '@/lib/haptics';

const topics = ['messages', 'consultations', 'privacy'] as const;

export default function SupportScreen() {
  const { colors, radius, space, type } = useTheme();
  const { token } = useSession();
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  const router = useRouter();
  const [contact, setContact] = useState<{ email: string | null } | null>(null);
  const [failure, setFailure] = useState<ApiFailureKind | null>(null);
  const [loading, setLoading] = useState(true);
  const [mailFailed, setMailFailed] = useState(false);
  const [expanded, setExpanded] = useState<typeof topics[number] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setContact(await api.getSupport());
      setFailure(null);
    } catch (error) {
      setFailure(classifyApiFailure(error));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function openMail() {
    if (!contact?.email) return;
    setMailFailed(false);
    try {
      await Linking.openURL(`mailto:${contact.email.split('@').map(encodeURIComponent).join('@')}`);
    } catch {
      setMailFailed(true);
    }
  }

  const reportRoute: Href = token
    ? { pathname: '/report-problem', params: requestId ? { requestId } : {} }
    : '/sign-in';

  return (
    <TabScreen title={t('support.title')} back>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, backgroundColor: colors.blueSoft, padding: space.lg, gap: space.md }}>
        <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="help-circle-outline" size={23} color={colors.primary} />
        </View>
        <Text style={[type.heading, { color: colors.text, flex: 1 }]}>{t('support.intro')}</Text>
      </View>

      <View style={{ borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.md }}>
        <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>{t('support.report')}</Text>
        <Text style={[type.body, { color: colors.muted }]}>{t('support.reportDescription')}</Text>
        <Button label={t(token ? 'support.startReport' : 'support.signInToReport')} onPress={() => router.push(reportRoute)} />
      </View>

      <View style={{ borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="mail-outline" size={20} color={colors.primary} />
          <Text accessibilityRole="header" style={[type.title, { color: colors.text, flex: 1 }]}>{t('support.emailLabel')}</Text>
        </View>
        {contact ? (
          <Text selectable={Boolean(contact.email)} style={[type.body, { color: contact.email ? colors.text : colors.muted }]}>
            {contact.email ?? t('support.unavailable')}
          </Text>
        ) : !failure ? <ActivityIndicator color={colors.primary} accessibilityLabel={t('common.loading')} /> : null}
        {contact?.email ? <Button label={t('support.emailAction')} variant="secondary" onPress={() => void openMail()} /> : null}
        {contact && !contact.email ? <Button label={t('common.retry')} variant="secondary" disabled={loading} onPress={() => void load()} /> : null}
        {failure ? <RecoveryState kind={failure} compact onRetry={() => void load()} retrying={loading} /> : null}
        {mailFailed ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{t('support.emailFailed')}</Text> : null}
      </View>

      <Text accessibilityRole="header" style={[type.title, { color: colors.text }]}>{t('support.questions')}</Text>
      <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' }}>
        {topics.map((topic, index) => {
          const open = expanded === topic;
          return (
            <View key={topic} style={{ borderTopWidth: index ? 1 : 0, borderTopColor: colors.border }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => {
                touchFeedback('selection');
                setExpanded(open ? null : topic);
              }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, padding: space.lg, backgroundColor: pressed ? colors.background : colors.surface })}>
                <Text style={[type.heading, { flex: 1, color: colors.text }]}>{t(`support.faq.${topic}.title`)}</Text>
                <Icon name={open ? 'chevron-down' : 'chevron-forward'} size={17} color={colors.muted} />
              </Pressable>
              {open ? <Text style={[type.body, { color: colors.muted, paddingHorizontal: space.lg, paddingBottom: space.lg }]}>{t(`support.faq.${topic}.body`)}</Text> : null}
            </View>
          );
        })}
      </View>
    </TabScreen>
  );
}
