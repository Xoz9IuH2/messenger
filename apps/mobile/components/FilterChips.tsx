import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { colors } from '../theme/colors';

const FILTERS = ['Все', 'Личные', 'Группы', 'Непрочитанные'];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPressIn={() => (scale.value = withSpring(0.95))}
      onPressOut={() => (scale.value = withSpring(1))}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive, animStyle]}
    >
      <Text style={[styles.text, active && styles.textActive]}>{label}</Text>
    </AnimatedPressable>
  );
}

export function FilterChips({
  active,
  onChange,
}: {
  active: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.row}>
      {FILTERS.map((f) => (
        <Chip
          key={f}
          label={f}
          active={f === active}
          onPress={() => onChange(f)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.primaryBg,
  },
  chipActive: { backgroundColor: colors.primary },
  text: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },
  textActive: { color: '#fff' },
});