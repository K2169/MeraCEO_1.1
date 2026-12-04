import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Input } from '@/components/input';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { api, type RequestItem } from '@/lib/api';

export function RateConsultation({ item }: { item: RequestItem }) {
  const { token } = useSession();
  const { colors, space, type } = useTheme();
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [rating, setRating] = useState<RequestItem['myRating']>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = rating ?? item.myRating;

  async function submit() {
    if (!token || !stars || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const result = await api.rateConsultation(token, item.id, stars, comment);
      setRating(result.rating);
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (saved) return <Text style={[type.caption, { color: colors.muted }]}>{t('rating.saved', { stars: saved.stars })}</Text>;
  return (
    <>
      <Button label={t('rating.title')} variant="secondary" onPress={() => setOpen(true)} />
      <BottomSheet visible={open} title={t('rating.title')} onClose={() => { if (!saving) setOpen(false); }}>
        <View style={{ gap: space.md }}>
          <Text style={[type.body, { color: colors.text }]}>{item.need?.title}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: stars === value }} accessibilityLabel={t('rating.stars', { stars: value })}
                onPress={() => setStars(value)} disabled={saving} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="star" filled={value <= stars} color={value <= stars ? colors.primary : colors.muted} />
              </Pressable>
            ))}
          </View>
          <Input label={t('rating.comment')} value={comment} onChangeText={setComment} multiline maxLength={500} editable={!saving} />
          {failed ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{t('common.genericError')}</Text> : null}
          <Button label={saving ? t('common.loading') : t('rating.send')} disabled={saving || !stars} onPress={() => void submit()} />
        </View>
      </BottomSheet>
    </>
  );
}
