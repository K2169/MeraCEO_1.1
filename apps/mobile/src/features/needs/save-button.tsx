import { useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';

import { Icon } from '@/components/icon';
import { useToast } from '@/components/toast';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { api } from '@/lib/api';
import { touchFeedback } from '@/lib/haptics';
import { t } from '@/i18n';

// A bookmark that saves a professional to come back to. It fills in straight away and goes back if saving fails.
export function SaveButton({ professionalId, saved, onChange, onSaved }: {
  professionalId: string;
  saved: boolean;
  onChange?: (saved: boolean) => void;
  onSaved?: (saved: boolean) => void;
}) {
  const { colors } = useTheme();
  const { token } = useSession();
  const { showToast } = useToast();
  const [on, setOn] = useState(saved);
  const saving = useRef(false);
  // Follow the value from outside (for example after the list reloads).
  useEffect(() => setOn(saved), [saved]);

  async function toggle() {
    if (!token || saving.current) return;
    saving.current = true;
    touchFeedback('selection');
    const next = !on;
    setOn(next);
    onChange?.(next);
    try {
      await (next ? api.saveProfessional(token, professionalId) : api.unsaveProfessional(token, professionalId));
      onSaved?.(next);
      showToast(t(next ? 'saved.addedToast' : 'saved.removedToast'), 'success');
    } catch {
      setOn(!next);
      onChange?.(!next);
      showToast(t('saved.failedToast'), 'error');
    } finally { saving.current = false; }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={t(on ? 'saved.remove' : 'saved.add')}
      onPress={toggle}
      hitSlop={8}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <Icon name="bookmark" size={22} color={on ? colors.primary : colors.muted} filled={on} />
    </Pressable>
  );
}
