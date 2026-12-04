import { useFocusEffect } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Keyboard, Pressable, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useTheme } from '@/components/use-theme';
import { getPreferences } from '@/features/settings/preferences';
import { t } from '@/i18n';
import { touchFeedback } from '@/lib/haptics';

const MAX_MESSAGE_LENGTH = 2000;
type DictationState = 'idle' | 'permission' | 'listening' | 'finishing';

export function ChatComposer({ draft, onChange, onSend, sending, contactBlocked }: {
  draft: string;
  onChange: (draft: string) => void;
  onSend: () => void;
  sending: boolean;
  contactBlocked: boolean;
}) {
  const { colors, radius, space, type } = useTheme();
  const [focused, setFocused] = useState(false);
  const [phase, setPhase] = useState<DictationState>('idle');
  const [hint, setHint] = useState<string | null>(null);
  const operation = useRef(0);
  const active = useRef(false);
  const canSend = Boolean(draft.trim()) && !sending && phase === 'idle';

  useFocusEffect(useCallback(() => {
    function cancel() {
      operation.current += 1;
      if (active.current) {
        active.current = false;
        ExpoSpeechRecognitionModule.abort();
      }
      setPhase('idle');
    }
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background' && active.current) cancel();
    });
    return () => {
      listener.remove();
      cancel();
    };
  }, []));

  useSpeechRecognitionEvent('result', ({ isFinal, results }) => {
    const text = results[0]?.transcript.trim();
    if (!active.current || !isFinal || !text) return;
    const separator = draft && !/\s$/.test(draft) ? ' ' : '';
    onChange(`${draft}${separator}${text}`.slice(0, MAX_MESSAGE_LENGTH));
  });

  useSpeechRecognitionEvent('error', ({ error }) => {
    if (!active.current) return;
    active.current = false;
    setPhase('idle');
    if (error === 'aborted') return;
    if (error === 'no-speech' || error === 'speech-timeout') setHint('chat.dictationNoSpeech');
    else if (error === 'not-allowed') setHint('chat.dictationPermission');
    else setHint('chat.dictationFailed');
  });

  useSpeechRecognitionEvent('end', () => {
    if (!active.current) return;
    active.current = false;
    setPhase('idle');
  });

  useEffect(() => {
    if (phase !== 'listening' && phase !== 'finishing') return;
    const timer = setTimeout(() => {
      if (!active.current) return;
      active.current = false;
      ExpoSpeechRecognitionModule.abort();
      setPhase('idle');
      setHint(phase === 'listening' ? 'chat.dictationNoSpeech' : 'chat.dictationFailed');
    }, phase === 'listening' ? 25_000 : 5_000);
    return () => clearTimeout(timer);
  }, [phase]);

  async function toggleDictation() {
    touchFeedback('selection');
    if (phase === 'listening') {
      setPhase('finishing');
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    if (phase !== 'idle') return;
    setHint(null);
    setPhase('permission');
    const session = ++operation.current;
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setHint('chat.dictationUnavailable');
        setPhase('idle');
        return;
      }
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (operation.current !== session) return;
      if (!permission.granted) {
        setHint('chat.dictationPermission');
        setPhase('idle');
        return;
      }
      Keyboard.dismiss();
      active.current = true;
      setPhase('listening');
      const deviceLocale = Intl.DateTimeFormat().resolvedOptions().locale;
      ExpoSpeechRecognitionModule.start({
        lang: getPreferences().language === 'hi' ? 'hi-IN' : /^en(?:-|$)/i.test(deviceLocale) ? deviceLocale : 'en-IN',
        interimResults: false,
        continuous: false,
      });
    } catch {
      if (operation.current !== session) return;
      active.current = false;
      setHint('chat.dictationFailed');
      setPhase('idle');
    }
  }

  const listening = phase === 'listening';
  const micBusy = phase === 'permission' || phase === 'finishing';

  return (
    <View style={{ gap: space.sm }}>
      {contactBlocked ? (
        <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{t('chat.contactInfoBlocked')}</Text>
      ) : null}
      {hint ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.muted }]}>{t(hint)}</Text> : null}
      {listening || phase === 'finishing' ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.primary }]}>{t(listening ? 'chat.dictationListening' : 'chat.dictationFinishing')}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
        <View style={{
          flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-end',
          borderRadius: 28, borderWidth: 1, borderColor: focused || listening ? colors.primary : colors.border,
          backgroundColor: colors.surface, paddingRight: space.xs,
        }}>
          <TextInput
            accessibilityLabel={t('chat.messageLabel')}
            value={draft}
            onChangeText={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.muted}
            selectionColor={colors.primary}
            multiline
            maxLength={MAX_MESSAGE_LENGTH}
            style={[type.body, {
              flex: 1, minWidth: 0, minHeight: 48, maxHeight: 120, paddingLeft: space.lg,
              paddingVertical: space.md, color: colors.text, fontSize: 15, lineHeight: 21, textAlignVertical: 'center',
            }]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t(listening ? 'chat.dictationStop' : 'chat.dictationStart')}
            accessibilityState={{ disabled: micBusy, busy: micBusy, selected: listening }}
            disabled={micBusy} onPress={() => void toggleDictation()}
            style={({ pressed }) => ({
              width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
              backgroundColor: listening || pressed ? colors.blueSoft : colors.surface,
            })}>
            {micBusy ? <ActivityIndicator color={colors.primary} size="small" /> : (
              <Icon name={listening ? 'mic-off-outline' : 'mic-outline'} size={20} color={listening ? colors.primary : colors.muted} />
            )}
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('chat.send')}
          accessibilityState={{ disabled: !canSend, busy: sending }} disabled={!canSend} onPress={onSend}
          style={({ pressed }) => ({
            width: 50, height: 50, alignItems: 'center', justifyContent: 'center',
            borderRadius: radius.pill, backgroundColor: canSend ? colors.primary : colors.blueSoft,
            opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.94 : 1 }],
          })}>
          {sending ? <ActivityIndicator color={colors.primary} size="small" /> : (
            <Icon name="paper-plane-outline" filled size={20} color={canSend ? colors.primaryText : colors.muted} />
          )}
        </Pressable>
      </View>
    </View>
  );
}
