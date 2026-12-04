import { Text, View } from 'react-native';

import { Button } from './button';
import { Icon } from './icon';
import type { ApiFailureKind } from '@/lib/api';
import { t } from '@/i18n';
import { useTheme } from './use-theme';

interface RecoveryStateProps {
  kind?: ApiFailureKind;
  scope?: 'section' | 'session';
  onRetry: () => void;
  retrying?: boolean;
  compact?: boolean;
}

// Explain what failed and keep one clear recovery action beside the affected content.
export function RecoveryState({ kind = 'unknown', scope = 'section', onRetry, retrying = false, compact = false }: RecoveryStateProps) {
  const { colors, radius, space, type } = useTheme();
  const reason = kind === 'connection' ? 'connection' : kind === 'service' ? 'service' : 'unknown';
  const titleKey = scope === 'session' ? `recovery.session.${reason}.title` : `recovery.${reason}.title`;
  const bodyKey = scope === 'session' ? `recovery.session.${reason}.body` : `recovery.${reason}.body`;

  return (
    <View accessibilityRole="alert" style={{ flexDirection: compact ? 'row' : 'column', alignItems: compact ? 'center' : 'flex-start', gap: space.md, padding: compact ? space.md : space.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md }}>
      <View style={{ width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blueSoft }}>
        <Icon name={kind === 'connection' ? 'wifi-off' : 'information-circle-outline'} size={18} color={colors.primary} />
      </View>
      <View style={{ flex: compact ? 1 : undefined, gap: space.xs }}>
        <Text style={[type.heading, { color: colors.text }]}>{t(titleKey)}</Text>
        <Text style={[type.footnote, { color: colors.muted }]}>{t(bodyKey)}</Text>
      </View>
      <Button small variant="secondary" label={t(retrying ? 'common.reconnecting' : reason === 'connection' ? 'common.reconnect' : 'common.retry')} onPress={onRetry} disabled={retrying} minHeight={44} />
    </View>
  );
}
