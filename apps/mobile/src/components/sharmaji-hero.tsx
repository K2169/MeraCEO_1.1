import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import logo from '../../assets/images/icon.png';
import { useTheme } from './use-theme';

export const sharmajiPortraits = {
  owner: require('../../assets/images/sharmaji-owner.jpg'),
  professional: require('../../assets/images/sharmaji-professional.jpg'),
};

export function SharmajiHero({ role, title, detail, access = false }: {
  role: 'owner' | 'professional';
  title: string;
  detail?: string;
  access?: boolean;
}) {
  const { colors, radius, space, type } = useTheme();
  const panel = role === 'owner' ? '#132E50' : '#123A3A';
  return (
    <View style={{ height: access ? 246 : 176, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: panel }}>
      <Image source={sharmajiPortraits[role]} accessibilityIgnoresInvertColors
        contentFit="cover" contentPosition={{ top: '15%', left: '50%' }}
        style={access ? StyleSheet.absoluteFill : { position: 'absolute', top: 0, right: 0, width: '48%', height: '100%' }} />
      {access ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#10203BE0', minHeight: 52, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: space.sm }}>
        <Image source={logo} style={{ width: 28, height: 28, borderRadius: radius.sm }} />
        <Text style={[type.title, { color: colors.solidText }]}>MeraCEO</Text>
      </View> : null}
      <View style={{ position: 'absolute', left: 0, right: access ? 0 : '44%', bottom: access ? 0 : space.lg, padding: space.lg, paddingBottom: space.xl, gap: space.sm, backgroundColor: access ? '#10203BE0' : panel }}>
        <Text accessibilityRole="header" style={[type.title, { color: colors.solidText }]}>{title}</Text>
        {detail ? <Text style={[type.caption, { color: '#D7E7F8' }]}>{detail}</Text> : null}
      </View>
      <Svg pointerEvents="none" width="100%" height={24} viewBox="0 0 400 26" preserveAspectRatio="none" style={{ position: 'absolute', bottom: 0 }}>
        <Path fill="#12D8A1" d="M0 14C108 36 189 22 256 19S355 11 400 1V26H0Z" />
        <Path fill="#0866E8" d="M0 8C82 -3 155 15 229 21S338 25 400 16V26H0Z" />
      </Svg>
    </View>
  );
}
