import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Feedback is optional. A rejected native call must never delay or block the action.
export function touchFeedback(kind: 'press' | 'selection') {
  if (Platform.OS === 'android') {
    const selection = Number(Platform.Version) >= 34 ? Haptics.AndroidHaptics.Segment_Tick : Haptics.AndroidHaptics.Clock_Tick;
    const effect = kind === 'press' ? Haptics.AndroidHaptics.Virtual_Key : selection;
    void Haptics.performAndroidHapticsAsync(effect).catch(() => {});
  } else if (Platform.OS === 'ios') {
    const feedback = kind === 'press' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light) : Haptics.selectionAsync();
    void feedback.catch(() => {});
  }
}
