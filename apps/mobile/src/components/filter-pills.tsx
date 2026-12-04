import { Pressable, ScrollView, Text, View } from 'react-native';

import { touchFeedback } from '@/lib/haptics';

import { useTheme } from './use-theme';

export interface Pill<T extends string> {
  value: T | null; // null means "all"
  label: string;
}

// A sideways-scrolling row of small pills where exactly one is selected. Used for expertise and needs.
export function FilterPills<T extends string>({ pills, selected, onSelect, compact = false }: { pills: Pill<T>[]; selected: T | null; onSelect: (value: T | null) => void; compact?: boolean }) {
  const { colors, radius, space, type } = useTheme();
  return (
    // The negative margin lets the row scroll edge to edge while the first pill lines up with the page.
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: compact ? space.xs : space.sm, paddingHorizontal: space.xl }} style={{ marginHorizontal: -space.xl, flexGrow: 0 }}>
      {pills.map((pill) => {
        const on = pill.value === selected;
        return (
          <Pressable
            key={pill.value ?? 'all'}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) touchFeedback('selection');
              onSelect(pill.value);
            }}
            style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
          >
            <View style={{
              minWidth: compact ? 44 : undefined,
              minHeight: compact ? 34 : 44,
              paddingHorizontal: compact ? space.sm + 2 : space.md + 2,
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: radius.pill,
              backgroundColor: on ? colors.primary : colors.surface,
              borderWidth: 1,
              borderColor: on ? colors.primary : colors.border,
            }}>
              <Text style={{ fontSize: compact ? type.footnote.fontSize : type.caption.fontSize, lineHeight: compact ? type.footnote.lineHeight : type.caption.lineHeight, fontFamily: compact ? 'DMSans_500Medium' : 'DMSans_600SemiBold', color: on ? colors.primaryText : colors.text }}>
                {pill.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
