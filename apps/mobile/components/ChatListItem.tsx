import { useEffect } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  interpolateColor,
} from 'react-native-reanimated';
import { Avatar } from './Avatar';
import type { ThemeColors } from '../theme/colors';
import { useStyles } from '../theme/theme';

interface Props {
  initials: string;
  name: string;
  preview: string;
  time: string;
  justUpdated?: boolean;
  online?: boolean;
  unreadCount?: number;
  onPress?: () => void;
  avatarUrl?: string | null;
  pinned?: boolean;
  muted?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function ChatListItem({
  initials,
  name,
  preview,
  time,
  justUpdated,
  online,
  unreadCount = 0,
  onPress,
  avatarUrl,
  pinned,
  muted,
}: Props) {
  const styles = useStyles(stylesFor);
  const scale = useSharedValue(1);
  const highlight = useSharedValue(0);

  useEffect(() => {
    if (justUpdated) {
      highlight.value = 1;
      highlight.value = withTiming(0, { duration: 1500 });
    }
  }, [justUpdated, highlight]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    backgroundColor: interpolateColor(
      highlight.value,
      [0, 1],
      ['rgba(124, 58, 237, 0)', 'rgba(124, 58, 237, 0.12)'],
    ),
  }));

  return (
    <AnimatedPressable
      onPressIn={() => (scale.value = withSpring(0.98))}
      onPressOut={() => (scale.value = withSpring(1))}
      onPress={onPress}
      style={[styles.container, animStyle]}
    >
      <Avatar initials={initials} online={online} avatarUrl={avatarUrl} />
      <View style={styles.body}>
        <View style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>
            {pinned ? '📌 ' : ''}
            {name}
          </Text>
          {!!time && (
            <Text style={styles.time}>
              {muted ? '🔕 ' : ''}
              {time}
            </Text>
          )}
        </View>
        <View style={styles.row}>
          <Text
            style={[styles.preview, justUpdated && styles.previewNew]}
            numberOfLines={1}
          >
            {preview}
          </Text>
          {unreadCount > 0 ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </AnimatedPressable>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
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
  previewNew: { color: colors.textPrimary, fontWeight: '600' },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});