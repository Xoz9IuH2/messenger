import { View, Text, StyleSheet, ViewStyle, Image } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withDelay,
} from 'react-native-reanimated';
import { useEffect } from 'react';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';
import { attachmentUrl } from '../lib/api';

interface Props {
  initials: string;
  size?: number;
  color?: string;
  online?: boolean;
  borderColor?: string;
  delay?: number;
  /** Относительный URL загруженного аватара (`/uploads/...`). */
  avatarUrl?: string | null;
}

export function Avatar({
  initials,
  size = 52,
  color,
  online,
  borderColor = '#fff',
  delay = 0,
  avatarUrl,
}: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const bgColor = color ?? colors.primary;
  const scale = useSharedValue(0.85);
  const opacity = useSharedValue(0);

  useEffect(() => {
    scale.value = withDelay(delay, withSpring(1, { damping: 12 }));
    opacity.value = withDelay(delay, withSpring(1));
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const dynamicStyle: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: bgColor,
  };

  return (
    <Animated.View style={[styles.wrap, dynamicStyle, animStyle]}>
      {avatarUrl ? (
        <Image
          source={{ uri: attachmentUrl(avatarUrl) }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <Text style={[styles.initials, { fontSize: size * 0.33 }]}>
          {initials}
        </Text>
      )}
      {online && (
        <View
          style={[
            styles.online,
            {
              borderColor,
              width: size * 0.24,
              height: size * 0.24,
              borderRadius: size * 0.12,
            },
          ]}
        />
      )}
    </Animated.View>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#fff', fontWeight: '700' },
  online: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: colors.success,
    borderWidth: 2,
  },
});