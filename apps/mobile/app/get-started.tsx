import { type Href, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { GoogleButton } from '@/components/google-button';
import { Icon, type IconName } from '@/components/icon';
import { sharmajiPortraits } from '@/components/sharmaji-hero';
import { useTheme } from '@/components/use-theme';
import { progress } from '@/features/auth/progress-store';
import { signInWithGoogle } from '@/features/auth/google-sign-in';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { api } from '@/lib/api';

const roles = ['owner', 'professional'] as const;
type Role = (typeof roles)[number];

const roleIcons: Record<Role, IconName> = { owner: 'storefront', professional: 'person-outline' };
// S1 / P1: welcome artwork, role selection, role benefits and account actions.
export default function GetStarted() {
  const { colors, radius, space, type } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const router = useRouter();
  const { startSession } = useSession();
  const insets = useSafeAreaInsets();
  const [role, setRole] = useState<Role>('owner');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);

  // Restore the most recent role selection.
  useEffect(() => {
    let active = true;
    void progress.getIntendedRole().then((saved) => {
      if (active && saved) setRole(saved);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void api.getDemoLoginAvailability().then(({ enabled }) => {
      if (active) setDemoEnabled(enabled);
    }).catch(() => {
      if (active) setDemoEnabled(false);
    });
    return () => { active = false; };
  }, []);

  // Persist role intent before opening the shared Google sign-in screen.
  async function enter(intent: 'signup' | 'login') {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await progress.setIntendedRole(role);
      router.push({ pathname: '/sign-in', params: { intent } } as Href);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function enterDemo() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await progress.setIntendedRole(role);
      const { sessionToken } = await api.signInWithDemo(role);
      await startSession(sessionToken);
      router.replace('/' as Href);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function enterWithGoogle() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await progress.setIntendedRole(role);
      const idToken = await signInWithGoogle();
      if (!idToken) return;
      const { sessionToken } = await api.signInWithGoogleToken(idToken);
      await startSession(sessionToken);
      router.replace('/' as Href);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const actionTone = role === 'professional' ? 'green' : 'brand';
  const heroHeight = Math.min(500, Math.max(360, windowHeight * 0.53));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: insets.bottom + space.lg, paddingHorizontal: space.lg, gap: space.md }}>
      <StatusBar style="light" />
      <View style={{ height: heroHeight, marginHorizontal: -space.lg, marginTop: -insets.top, backgroundColor: '#10203B', overflow: 'hidden' }}>
        <Image source={sharmajiPortraits[role]} accessibilityIgnoresInvertColors contentFit="cover"
          contentPosition={{ top: '2%', left: '50%' }} style={{ width: '100%', height: '100%' }} />
        <View style={{ position: 'absolute', top: insets.top + space.sm, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.md, backgroundColor: '#10203BE8' }}>
          <Image source={require('../assets/images/icon.png')} style={{ width: 28, height: 28, borderRadius: radius.sm }} />
          <Text style={[type.title, { color: '#FFFFFF' }]}>MeraCEO</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: -space.lg }}>
        {roles.map((item) => {
          const selected = item === role;
          return (
            <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected, disabled: busy }}
              disabled={busy} onPress={() => setRole(item)}
              style={({ pressed }) => ({
                flex: 1, minHeight: 50, padding: space.sm, gap: space.sm, alignItems: 'center',
                justifyContent: 'center', flexDirection: 'row', borderRadius: radius.pill, backgroundColor: selected ? colors.blueSoft : colors.surface,
                borderWidth: 1, borderColor: selected ? colors.primary : colors.border, opacity: pressed ? 0.72 : 1,
              })}>
              <Icon name={roleIcons[item]} size={19} color={selected ? colors.primary : colors.muted} />
              <Text style={[type.caption, { color: selected ? colors.primary : colors.text, flexShrink: 1 }]}>{t(`welcome.selector.${item}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: space.sm }}>
        <GoogleButton label={busy ? t('common.loading') : t('welcome.continueGoogle')} onPress={() => void enterWithGoogle()} disabled={busy} />
        <Button tone={actionTone} label={t('welcome.emailPhone')} variant="secondary" minHeight={48} disabled={busy} onPress={() => void enter('login')} />
        {failed ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{t('common.genericError')}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs, minHeight: 44 }}>
        <Text style={[type.caption, { color: colors.muted }]}>{t('welcome.newUser')}</Text>
        <Pressable accessibilityRole="link" onPress={() => void enter('signup')} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xs }}>
          <Text style={[type.caption, { color: colors.text, fontFamily: 'System', fontWeight: '600', textDecorationLine: 'underline', textDecorationColor: colors.solidGreen }]}>{t('welcome.createAccount')}</Text>
        </Pressable>
      </View>
      {demoEnabled ? <Button tone={actionTone} small label={t('welcome.tryDemo', { role: t(`role.${role}`) })} variant="ghost" minHeight={44} disabled={busy} onPress={() => void enterDemo()} /> : null}
      <Pressable accessibilityRole="link" onPress={() => router.push('/support' as Href)} style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
        <Text style={[type.footnote, { color: colors.muted }]}>{t('support.title')}</Text>
      </Pressable>
    </ScrollView>
  );
}
