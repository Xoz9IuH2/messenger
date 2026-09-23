import { StyleSheet, Text, View, Pressable } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from './Avatar';
import { colors } from '../theme/colors';

interface Props {
  initials: string;
  name: string;
  preview: string;
  time: string;
  unread?: number;
  online?: boolean;
  muted?: boolean;
  avatarColor?: string;
  isGroup?: boolean;      // <-- проверь, что есть
  delay?: number;         // <-- проверь, что есть
  onPress?: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ChatListItem({
  initials,
  name,
  preview,
  time,
  unread,
  online,
  muted,
  onPress,
}: Props) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPressIn={() => (scale.value = withSpring(0.98))}
      onPressOut={() => (scale.value = withSpring(1))}
      onPress={onPress}
      style={[styles.container, animStyle]}
    >
      <Avatar initials={initials} online={online} />

      <View style={styles.body}>
        <View style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.time}>{time}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.preview} numberOfLines={1}>
            {preview}
          </Text>
          {muted && (
            <Ionicons
              name="notifications-off-outline"
              size={14}
              color={colors.textMuted}
              style={styles.muteIcon}
            />
          )}
          {!!unread && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unread}</Text>
            </View>
          )}
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  body: { flex: 1, gap: 3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: { fontSize: 16, fontWeight: '600', color: colors.textPrimary, flex: 1 },
  time: { fontSize: 12, color: colors.textMuted },
  preview: { fontSize: 14, color: colors.textMuted, flex: 1 },
  muteIcon: { marginLeft: 4 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '600' },
});