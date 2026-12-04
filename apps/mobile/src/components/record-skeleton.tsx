import { View } from 'react-native';

import { t } from '@/i18n';

import { useTheme } from './use-theme';

export function RecordSkeleton({ count = 3 }: { count?: number }) {
  const { colors, radius, space } = useTheme();
  return (
    <View accessible accessibilityLabel={t('common.loading')} accessibilityState={{ busy: true }} style={{ gap: space.md }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ gap: space.sm, padding: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.blueSoft }} />
            <View style={{ flex: 1, gap: space.sm }}>
              <View style={{ backgroundColor: colors.blueSoft, borderRadius: radius.sm, height: 12, width: '68%' }} />
              <View style={{ backgroundColor: colors.blueSoft, borderRadius: radius.sm, height: 8, width: '48%' }} />
            </View>
          </View>
          <View style={{ backgroundColor: colors.blueSoft, borderRadius: radius.sm, height: 8, width: '84%' }} />
        </View>
      ))}
    </View>
  );
}
