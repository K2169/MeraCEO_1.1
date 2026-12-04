import { type Href } from 'expo-router';
import { TabList, TabSlot, Tabs, TabTrigger } from 'expo-router/ui';
import { Pressable, Text, View, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { touchFeedback } from '@/lib/haptics';

import { Icon, type IconName } from './icon';
import { useTheme } from './use-theme';

export interface TabItem {
  name: string; // route file name inside the layout folder (index, requests, account)
  href: Href;
  label: string;
  icon: IconName;
  badge?: number; // a small red count on the icon (for example unread notifications)
}

// One button in the bar: icon over label. The selected tab gets an immediate blue pill behind its icon, a thicker icon line, and a blue bold label. The tab trigger passes isFocused and the press handlers.
function TabButton({ item, isFocused, onPress, ...rest }: Pick<PressableProps, 'onPress' | 'onLongPress'> & { item: TabItem; isFocused?: boolean }) {
  const { colors } = useTheme();
  const color = isFocused ? colors.primary : colors.muted;
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: !!isFocused }} {...rest}
      onPress={(event) => {
        if (!isFocused && onPress) touchFeedback('selection');
        onPress?.(event);
      }}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 6, opacity: pressed ? 0.74 : 1 })}>
      <View style={{ width: 48, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        {/* The pill behind the icon */}
        {isFocused ? <View style={{ position: 'absolute', width: 48, height: 32, borderRadius: 16, backgroundColor: colors.blueSoft }} /> : null}
        <View>
          <Icon name={item.icon} size={22} color={color} strokeWidth={isFocused ? 2.4 : 1.8} />
          {item.badge ? (
            <View style={{ position: 'absolute', top: -5, right: -9, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.danger, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.solidText, fontSize: 10, lineHeight: 13, fontFamily: 'DMSans_700Bold' }}>{item.badge > 9 ? '9+' : item.badge}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.9}
        style={{
          alignSelf: 'stretch',
          marginTop: 2,
          fontSize: 11,
          lineHeight: 14,
          color,
          fontFamily: isFocused ? 'DMSans_600SemiBold' : 'DMSans_500Medium',
          textAlign: 'center',
          flexShrink: 1,
        }}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

// The bottom tab bar shared by the owner and professional homes: a normal full-width bar with a thin line on
// top, sitting above the phone's gesture area. Each home passes its own tabs.
export function AppTabs({ items, hiddenItems = [] }: { items: TabItem[]; hiddenItems?: Pick<TabItem, 'name' | 'href'>[] }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs>
      <TabSlot />
      <TabList
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingBottom: insets.bottom,
        }}
      >
        {items.map((item) => (
          <TabTrigger key={item.name} name={item.name} href={item.href} asChild>
            <TabButton item={item} />
          </TabTrigger>
        ))}
        {hiddenItems.map((item) => (
          <TabTrigger key={item.name} name={item.name} href={item.href} style={{ display: 'none' }} />
        ))}
      </TabList>
    </Tabs>
  );
}
