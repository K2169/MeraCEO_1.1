import { useState } from 'react';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { useTheme } from '@/components/use-theme';
import { useSession } from '@/features/auth/session-provider';
import { t } from '@/i18n';
import { api, type RequestStatus } from '@/lib/api';

export function OpportunityInterestSheet({ needId, title, visible, onClose, onSubmitted }: {
  needId: string;
  title: string;
  visible: boolean;
  onClose: () => void;
  onSubmitted: (interest: { id: string; status: RequestStatus }) => void;
}) {
  const { colors, space, type } = useTheme();
  const { token } = useSession();
  const [proposal, setProposal] = useState('');
  const [fee, setFee] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const feeValid = !fee.trim() || (/^\d{1,7}(?:\.\d{1,2})?$/.test(fee.trim()) && Number(fee) > 0 && Number(fee) <= 1_000_000);

  async function submit() {
    if (!token || !proposal.trim() || !feeValid || sending) return;
    setSending(true);
    setFailed(false);
    try {
      const { interest } = await api.sendOpportunityInterest(token, needId, {
        note: proposal.trim(),
        ...(fee.trim() ? { proposedFeePaise: Math.round(Number(fee) * 100) } : {}),
      });
      onSubmitted({ id: interest.id, status: interest.status });
      setProposal('');
      setFee('');
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={() => { if (!sending) onClose(); }} title={t('interest.express')}>
      <View style={{ gap: space.md }}>
        <Text style={[type.heading, { color: colors.text }]}>{title}</Text>
        <Input label={t('interest.proposal')} value={proposal} onChangeText={setProposal} multiline maxLength={2000} editable={!sending} />
        <Input label={t('interest.fee')} value={fee} onChangeText={setFee} keyboardType="numeric" editable={!sending}
          error={!feeValid ? t('interest.invalidFee') : undefined} />
        {failed ? <Text accessibilityRole="alert" style={[type.caption, { color: colors.danger }]}>{t('interest.sendFailed')}</Text> : null}
        <Button label={sending ? t('common.loading') : t('interest.send')} disabled={sending || !proposal.trim() || !feeValid} onPress={() => void submit()} />
      </View>
    </BottomSheet>
  );
}
