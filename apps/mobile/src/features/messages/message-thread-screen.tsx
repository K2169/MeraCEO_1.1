import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { type Href, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInUp, ReduceMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ParticipantLink, participantProfile } from '@/components/participant-link';
import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { RecordSkeleton } from '@/components/record-skeleton';
import { RecoveryState } from '@/components/recovery-state';
import { TabScreen } from '@/components/tab-screen';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { touchFeedback } from '@/lib/haptics';
import { hasContactInformation } from '@meraceo/shared';

import { useToast } from '@/components/toast';
import { ChatComposer } from './chat-composer';
import { api, ApiError, classifyApiFailure, type ApiFailureKind, type ChatMessage, type RequestItem } from '@/lib/api';

type ThreadMessage = ChatMessage & { localKey?: string; delivery?: 'sending' | 'failed' | 'blocked' };

const sendEntrance = FadeInUp.duration(220).withInitialValues({ opacity: 0, translateY: 14 }).reduceMotion(ReduceMotion.System);

function clock(iso: string) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

function dateLabel(date: Date) {
  return date.toDateString() === new Date().toDateString()
    ? t('chat.today')
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function sameGroup(first: ChatMessage | undefined, second: ChatMessage) {
  if (!first || first.senderId !== second.senderId) return false;
  const earlier = new Date(first.createdAt);
  const later = new Date(second.createdAt);
  return earlier.toDateString() === later.toDateString() && Math.abs(later.getTime() - earlier.getTime()) < 5 * 60_000;
}

export function MessageThreadScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const router = useRouter();
  const { colors, radius, space, type } = useTheme();
  const { token, user } = useSession();
  const { showToast } = useToast();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const nearEnd = useRef(true);
  const messageRevision = useRef(0);
  const reloading = useRef(false);
  const sendingMessage = useRef(false);
  const focused = useRef(false);
  const sendSound = useAudioPlayer(require('../../../assets/message-sent.wav'));
  const [request, setRequest] = useState<RequestItem | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<ApiFailureKind | null>(null);
  const [contactBlocked, setContactBlocked] = useState(false);
  const [startingCall, setStartingCall] = useState(false);

  const reload = useCallback(async () => {
    if (!token || !requestId || reloading.current || sendingMessage.current) return;
    reloading.current = true;
    const revision = messageRevision.current;
    try {
      const thread = await api.getMessages(token, requestId);
      setRequest(thread.request);
      if (revision === messageRevision.current) {
        setMessages((current) => {
          const localKeys = new Map(current?.map(({ id, localKey }) => [id, localKey]));
          return [
            ...thread.messages.map((message) => ({ ...message, localKey: localKeys.get(message.id) })),
            ...(current?.filter((message) => message.delivery === 'failed' || message.delivery === 'blocked') ?? []),
          ];
        });
      }
      setFailure(null);
    } catch (error) { setFailure(classifyApiFailure(error)); }
    finally {
      reloading.current = false;
      setLoading(false);
    }
  }, [requestId, token]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    void reload();
    const interval = setInterval(() => { void reload(); }, 5000);
    return () => {
      focused.current = false;
      clearInterval(interval);
    };
  }, [reload]));

  async function playSendSound() {
    if (!focused.current || AppState.currentState !== 'active') return;
    try {
      if (Platform.OS === 'ios') {
        await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
      }
      if (!focused.current || AppState.currentState !== 'active') return;
      await sendSound.seekTo(0);
      if (focused.current && AppState.currentState === 'active') sendSound.play();
    } catch {
      // Audio feedback is optional and never changes delivery state.
    }
  }

  const role = user?.role ?? 'owner';
  const otherName = role === 'owner' ? request?.professional?.name ?? '' : request?.owner?.businessName ?? '';
  const otherPhoto = role === 'owner' ? request?.professional?.photoUrl : request?.owner?.photoUrl;
  async function deliver(pending: ThreadMessage) {
    if (!token || !requestId || sendingMessage.current) return;
    sendingMessage.current = true;
    messageRevision.current += 1;
    nearEnd.current = true;
    touchFeedback('press');
    setSending(true);
    setMessages((current) => {
      const list = current ?? [];
      const queued: ThreadMessage = { ...pending, delivery: 'sending' };
      return list.some((message) => message.id === queued.id)
        ? list.map((message) => message.id === queued.id ? queued : message)
        : [...list, queued];
    });
    try {
      const sent = await api.sendMessage(token, requestId, pending.body);
      // Keep the key stable so acknowledgment updates the same bubble without replaying the animation.
      setMessages((current) => current?.map((message) => message.id === pending.id ? { ...sent, localKey: pending.localKey } : message) ?? null);
      void playSendSound();
    } catch (error) {
      const blocked = error instanceof ApiError && error.code === 'contact_info_not_allowed';
      if (blocked) setContactBlocked(true);
      setMessages((current) => current?.map((message) => message.id === pending.id
        ? { ...message, delivery: blocked ? 'blocked' : 'failed' } : message) ?? null);
    } finally {
      sendingMessage.current = false;
      setSending(false);
    }
  }

  function submit() {
    const body = draft.trim();
    if (!token || !requestId || !user || !body || sendingMessage.current) return;
    const blocked = hasContactInformation(body);
    setContactBlocked(blocked);
    if (blocked) return;
    const id = `local-${messageRevision.current}`;
    setDraft('');
    void deliver({ id, localKey: id, senderId: user.id, body, createdAt: new Date().toISOString(), readAt: null });
  }

  const startVideoCall = async () => {
    if (!token || !requestId || startingCall) return;
    setStartingCall(true);
    try {
      const { call } = await api.startCall(token, requestId);
      router.push(`/call/${requestId}?callId=${call.id}` as Href);
    } catch (error) {
      const message = error instanceof ApiError && error.code === 'call_in_progress'
        ? t('chat.callInProgress')
        : error instanceof ApiError && error.code === 'video_calls_unavailable'
          ? t('chat.videoNotConfigured')
          : t('chat.callFailed');
      showToast(message, 'error');
    } finally { setStartingCall(false); }
  };

  async function emailParticipant() {
    if (!token || !requestId) return;
    try {
      const { email } = await api.getContactEmail(token, requestId);
      await Linking.openURL(`mailto:${email.split('@').map(encodeURIComponent).join('@')}`);
    } catch (error) {
      showToast(error instanceof ApiError ? t('chat.emailUnavailable') : t('chat.noMailApp'), 'info');
    }
  }

  const followLatest = () => {
    if (nearEnd.current) scroll.current?.scrollToEnd({ animated: false });
  };

  const footer = request ? (
    <ChatComposer draft={draft} onChange={(value) => {
      setDraft(value);
      if (!hasContactInformation(value)) setContactBlocked(false);
    }} onSend={submit} sending={sending} contactBlocked={contactBlocked} />
  ) : null;

  return (
    <TabScreen
      avoidKeyboard
      title={otherName || t('chat.conversation')}
      back
      actions={
        <>
          {request && request.kind !== 'interest' ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={t('chat.email')}
                onPress={() => void emailParticipant()}
                style={({ pressed }) => ({ width: 44, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <Icon name="mail-outline" size={21} color={colors.primary} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('chat.videoCall')} accessibilityState={{ disabled: startingCall }}
                disabled={startingCall} onPress={() => void startVideoCall()}
                style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: startingCall || pressed ? 0.65 : 1 })}>
                {startingCall ? <ActivityIndicator color={colors.primary} size="small" /> : <Icon name="videocam-outline" size={23} color={colors.primary} />}
              </Pressable>
            </>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('support.title')}
            onPress={() => router.push({ pathname: '/support', params: request?.kind !== 'interest' && requestId ? { requestId } : {} })}
            style={({ pressed }) => ({ width: 44, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Icon name="help-circle-outline" size={21} color={colors.primary} />
          </Pressable>
        </>
      }
      footer={footer}
      scrollRef={(instance) => { scroll.current = instance; }}
      onScroll={({ nativeEvent }) => {
        nearEnd.current = nativeEvent.contentSize.height - nativeEvent.contentOffset.y - nativeEvent.layoutMeasurement.height <= 64;
      }}
      onContentSizeChange={followLatest}
      onScrollLayout={followLatest}
    >
      {request ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <ParticipantLink href={participantProfile(request, role)} name={otherName}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar name={otherName} url={otherPhoto ?? null} size={38} icon={role === 'owner' ? 'person' : 'business'} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={[type.heading, { color: colors.text }]}>{request.need?.title ?? otherName}</Text>
              </View>
              {participantProfile(request, role) ? <Icon name="chevron-forward" size={16} color={colors.muted} /> : null}
            </View>
          </ParticipantLink>
        </View>
      ) : null}
      {failure ? <RecoveryState kind={failure} compact onRetry={() => { setLoading(true); void reload(); }} retrying={loading} /> : null}
      {loading && messages === null && !failure ? <RecordSkeleton count={2} /> : null}
      {messages?.length === 0 && !loading && !failure ? <View style={{ flex: 1, minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: space.xs }}><Icon name="mail-outline" size={28} color={colors.muted} /><Text style={[type.body, { color: colors.muted, textAlign: 'center' }]}>{t('chat.noMessages')}</Text></View> : null}
      {messages?.length ? (
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          {messages.map((message, index) => {
            const mine = message.senderId === user?.id;
            const date = new Date(message.createdAt);
            const previous = messages[index - 1];
            const next = messages[index + 1];
            const newDay = !previous || new Date(previous.createdAt).toDateString() !== date.toDateString();
            const groupEnd = !next || !sameGroup(next, message);
            const fill = mine ? colors.primary : colors.surface;
            const ink = mine ? colors.primaryText : colors.text;
            const metadataColor = mine ? colors.primaryText : colors.muted;
            const failed = message.delivery === 'failed' || message.delivery === 'blocked';
            const receipt = message.delivery === 'sending' ? 'chat.sending'
              : message.readAt ? 'chat.read' : 'chat.sent';
            return (
              <View key={message.localKey ?? message.id} style={{ marginTop: newDay ? space.md : sameGroup(previous, message) ? space.xs : space.md }}>
                {newDay ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md }}>
                    <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                    <Text style={[type.footnote, { color: colors.muted, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs }]}>{dateLabel(date)}</Text>
                    <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                  </View>
                ) : null}
                <Animated.View entering={message.delivery === 'sending' ? sendEntrance : undefined}
                  style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', marginHorizontal: space.xs,
                    paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: fill, borderRadius: radius.lg,
                    borderBottomRightRadius: mine && groupEnd ? space.xs : radius.lg,
                    borderBottomLeftRadius: !mine && groupEnd ? space.xs : radius.lg }}>
                  {groupEnd ? (
                    <Svg width={10} height={12} pointerEvents="none" accessible={false}
                      style={{ position: 'absolute', bottom: 0, ...(mine ? { right: -5 } : { left: -5 }) }}>
                      <Path d={mine ? 'M0 0H5Q5 9 10 12H0Z' : 'M10 0H5Q5 9 0 12H10Z'} fill={fill} />
                    </Svg>
                  ) : null}
                  <Text selectable style={[type.body, { color: ink, fontSize: 15, lineHeight: 22 }]}>{message.body}</Text>
                  {groupEnd || message.delivery ? (
                    <View style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: 2 }}>
                      <Text style={[type.footnote, { color: metadataColor }]}>{clock(message.createdAt)}</Text>
                      {mine && !failed ? (
                        <View accessible accessibilityLabel={t(receipt)}>
                          <Icon name={message.delivery === 'sending' ? 'time-outline' : message.readAt ? 'checkmark-done' : 'checkmark'} size={14} color={metadataColor} />
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </Animated.View>
                {failed ? (
                  <Pressable accessibilityRole="button" disabled={sending || (message.delivery === 'blocked' && Boolean(draft))}
                    onPress={() => {
                      if (message.delivery === 'blocked') {
                        setMessages((current) => current?.filter((item) => item.id !== message.id) ?? null);
                        setDraft(message.body);
                      } else void deliver(message);
                    }}
                    style={{ alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm }}>
                    <Text style={[type.caption, { color: colors.danger }]}>{t(message.delivery === 'blocked' ? 'chat.editBlocked' : 'chat.retrySend')}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </TabScreen>
  );
}
