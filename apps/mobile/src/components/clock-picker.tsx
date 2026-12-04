import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { t } from '@/i18n';

import { BottomSheet } from './bottom-sheet';
import { Button } from './button';
import { Icon } from './icon';
import { useTheme } from './use-theme';

const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function pickerDate(value: string) {
  const [hour, minute] = (validTime.test(value) ? value : '09:00').split(':').map(Number);
  return new Date(2024, 0, 15, hour, minute);
}

function clockValue(date: Date) {
  return [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':');
}

const clockFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const is24Hour = !clockFormat.resolvedOptions().hour12;

export function ClockPicker({ label, value, onSelect, error, allowed }: {
  label: string;
  value: string;
  onSelect: (value: string) => void;
  error?: string;
  allowed?: readonly string[];
}) {
  const { colors, radius, type, space } = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const initial = value || allowed?.[0] || '09:00';

  function confirm(next: string) {
    if (allowed && !allowed.includes(next)) {
      setUnavailable(true);
      setOpen(false);
      return;
    }
    setUnavailable(false);
    setOpen(false);
    onSelect(next);
  }

  return (
    <View style={{ gap: space.sm }}>
      <Text style={[type.caption, { color: colors.muted }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value ? clockFormat.format(pickerDate(value)) : '' }}
        disabled={allowed?.length === 0} onPress={() => { setDraft(initial); setUnavailable(false); setOpen(true); }}
        style={({ pressed }) => ({
          minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          paddingHorizontal: space.md, borderWidth: 1, borderColor: error ? colors.danger : colors.border,
          borderRadius: radius.md, backgroundColor: pressed ? colors.blueSoft : colors.surface,
        })}>
        <Text style={[type.body, { color: value ? colors.text : colors.muted }]}>{value ? clockFormat.format(pickerDate(value)) : t('clock.select')}</Text>
        <Icon name="time-outline" size={21} color={colors.primary} />
      </Pressable>
      {error || unavailable ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{error ?? t('clock.unavailable')}</Text> : null}
      {open && Platform.OS === 'android' ? (
        <DateTimePicker mode="time" display="clock" is24Hour={is24Hour} value={pickerDate(initial)}
          onValueChange={(_, date) => confirm(clockValue(date))} onDismiss={() => setOpen(false)} />
      ) : null}
      {open && Platform.OS !== 'android' ? (
        <BottomSheet visible onClose={() => setOpen(false)} title={label}>
          {Platform.OS === 'ios' ? (
            <DateTimePicker mode="time" display="spinner" value={pickerDate(draft)}
              onValueChange={(_, date) => setDraft(clockValue(date))} />
          ) : (
            <TextInput accessibilityLabel={label} value={draft} onChangeText={setDraft} placeholder="HH:mm"
              style={[type.body, { minHeight: 48, color: colors.text }]} />
          )}
          <Button label={t('consult.confirm')} disabled={!validTime.test(draft) || !!allowed && !allowed.includes(draft)} onPress={() => confirm(draft)} />
        </BottomSheet>
      ) : null}
    </View>
  );
}
