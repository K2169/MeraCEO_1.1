import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEvent } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useTheme } from '@/components/use-theme';
import { t } from '@/i18n';

const OWNER_HOME_GUIDE_KEY = 'meraceo.owner-home-guide-dismissed.v1';
const OWNER_HOME_CLIP = require('@/assets/videos/gif_testing_2.mp4');
const OWNER_DISCOVERY_CLIP = require('@/assets/videos/gift_testing_1.mp4');

export function OwnerHomeExplainerClip({ onPlaybackChange }: { onPlaybackChange: (playing: boolean) => void }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(OWNER_HOME_GUIDE_KEY)
      .then((value) => { if (active) setVisible(value !== 'dismissed'); })
      .catch(() => { if (active) setVisible(true); });
    return () => { active = false; };
  }, []);

  const dismiss = useCallback(() => {
    setVisible(false);
    void AsyncStorage.setItem(OWNER_HOME_GUIDE_KEY, 'dismissed').catch(() => undefined);
  }, []);

  if (!visible) return null;
  return <ExplainerClip
    source={OWNER_HOME_CLIP}
    title={t('dashboard.ownerHomeClipTitle')}
    body={t('dashboard.ownerHomeClipBody')}
    description={t('dashboard.ownerHomeClipDescription')}
    onPlaybackChange={onPlaybackChange}
    onDismiss={dismiss}
  />;
}

export function OwnerDiscoveryExplainerClip() {
  return <ExplainerClip
    source={OWNER_DISCOVERY_CLIP}
    title={t('discover.explainerTitle')}
    body={t('discover.explainerBody')}
    description={t('discover.explainerDescription')}
  />;
}

function ExplainerClip({
  source,
  title,
  body,
  description,
  onPlaybackChange,
  onDismiss,
}: {
  source: number;
  title: string;
  body: string;
  description: string;
  onPlaybackChange?: (playing: boolean) => void;
  onDismiss?: () => void;
}) {
  const { colors, radius, space, type } = useTheme();
  const player = useVideoPlayer(source, (instance) => {
    instance.loop = false;
    instance.muted = true;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  useFocusEffect(
    useCallback(() => {
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') player.pause();
      });
      return () => {
        subscription.remove();
        player.pause();
        onPlaybackChange?.(false);
      };
    }, [onPlaybackChange, player]),
  );

  useEffect(() => { onPlaybackChange?.(isPlaying); }, [isPlaying, onPlaybackChange]);

  function togglePlayback() {
    if (isPlaying) {
      player.pause();
      return;
    }
    // Expo Video exposes currentTime as an imperative player property.
    // eslint-disable-next-line react-hooks/immutability
    if (player.duration > 0 && player.currentTime >= player.duration) player.currentTime = 0;
    player.muted = true;
    player.play();
  }

  return (
    <View style={{ padding: space.md, gap: space.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={[type.heading, { color: colors.text }]}>{title}</Text>
          <Text style={[type.caption, { color: colors.muted }]}>{body}</Text>
        </View>
        {onDismiss ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('dashboard.dismissClip')}
            hitSlop={4}
            onPress={onDismiss}
            style={({ pressed }) => ({ width: 44, height: 44, marginTop: -space.xs, marginRight: -space.xs, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name="close-circle-outline" size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.background }}>
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          contentFit="cover"
          nativeControls={false}
          surfaceType="textureView"
          accessible
          accessibilityLabel={description}
        />
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'flex-end', justifyContent: 'flex-end', padding: space.xs, zIndex: 1, elevation: 1 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(isPlaying ? 'dashboard.clipPause' : 'dashboard.clipPlay')}
            accessibilityHint={t('dashboard.clipPlaybackHint')}
            accessibilityState={{ selected: isPlaying }}
            onPress={togglePlayback}
            style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.72 : 1 })}
          >
            <View pointerEvents="none" style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.primary }}>
              <Icon name={isPlaying ? 'pause' : 'play'} size={16} color={colors.primaryText} />
            </View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
