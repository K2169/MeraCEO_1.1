import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/components/use-theme';
import { Icon } from '@/components/icon';
import { t } from '@/i18n';

const HOME_VIDEO = require('@/assets/videos/video_testing_1.mp4');

// Shared home-screen brand video. It only plays while this screen is focused and the app is active.
export function DashboardVideo({ pausePlayback = false }: { pausePlayback?: boolean }) {
  const { colors, radius, space } = useTheme();
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const player = useVideoPlayer(HOME_VIDEO, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.audioMixingMode = 'auto';
  });

  useFocusEffect(
    useCallback(() => {
      const syncPlayback = (state: string | null | undefined) => {
        if (state === 'active' && !paused && !pausePlayback) player.play();
        else player.pause();
      };
      syncPlayback(AppState.currentState);
      const subscription = AppState.addEventListener('change', syncPlayback);
      return () => {
        subscription.remove();
        player.pause();
      };
    }, [paused, pausePlayback, player]),
  );

  function toggleSound() {
    // Expo Video exposes mute as an imperative player property.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = !muted;
    setMuted((current) => !current);
  }

  function togglePlayback() {
    if (paused) player.play();
    else player.pause();
    setPaused((current) => !current);
  }

  const label = t(muted ? 'dashboard.videoUnmute' : 'dashboard.videoMute');
  const playbackLabel = t(paused ? 'dashboard.videoResume' : 'dashboard.videoPause');
  return (
    <View style={{ width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.surface }}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        accessible
        accessibilityLabel={t('dashboard.videoDescription')}
      />
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: space.sm, padding: space.md }]}>
        <Pressable
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={playbackLabel}
          accessibilityHint={t('dashboard.videoPlaybackHint')}
          accessibilityState={{ selected: !paused }}
          onPress={togglePlayback}
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.pill,
            backgroundColor: colors.primary,
            opacity: pressed ? 0.82 : 0.96,
          })}
        >
          <Icon name={paused ? 'play' : 'pause'} size={18} color={colors.primaryText} />
        </Pressable>
        <Pressable
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('dashboard.videoSoundHint')}
          accessibilityState={{ selected: !muted }}
          onPress={toggleSound}
          style={({ pressed }) => ({
            width: 36,
            height: 36,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.pill,
            backgroundColor: colors.primary,
            opacity: pressed ? 0.82 : 0.96,
          })}
        >
          <Icon name={muted ? 'volume-mute' : 'volume-high'} size={18} color={colors.primaryText} />
        </Pressable>
      </View>
    </View>
  );
}
