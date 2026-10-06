import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withDelay,
} from 'react-native-reanimated';
import { useEffect } from 'react';
import { colors } from '../theme/colors';

interface Props {
  initials: string;
  size?: number;
  color?: string;
  online?: boolean;
  borderColor?: string;
  delay?: number;
}

export function Avatar({
  initials,
  size = 52,
  color = colors.primary,
  online,
  borderColor = '#fff',
  delay = 0,
}: Props) {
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
    backgroundColor: color,
  };

  return (
    <Animated.View style={[styles.wrap, dynamicStyle, animStyle]}>
      <Text style={[styles.initials, { fontSize: size * 0.33 }]}>
        {initials}
      </Text>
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

const styles = StyleSheet.create({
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