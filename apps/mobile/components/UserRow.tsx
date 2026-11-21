import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from './Avatar';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

interface Props {
  username: string;
  subtitle?: string;
  time?: string;
  onPress?: () => void;
  rightAction?: {
    icon: keyof typeof Ionicons.glyphMap;
    color?: string;
    onPress: () => void;
  };
}

function toInitials(username: string): string {
  const parts = username.split(/[\s_.-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function UserRow({
  username,
  subtitle,
  time,
  onPress,
  rightAction,
}: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);

  return (
    <Pressable onPress={onPress} style={styles.row}>
      <Avatar initials={toInitials(username)} size={48} />

      <View style={styles.body}>
        <Text style={styles.username} numberOfLines={1}>
          @{username}
        </Text>
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>

      {!!time && <Text style={styles.time}>{time}</Text>}

      {rightAction && (
        <Pressable
          onPress={rightAction.onPress}
          hitSlop={10}
          style={styles.action}
        >
          <Ionicons
            name={rightAction.icon}
            size={22}
            color={rightAction.color ?? colors.textMuted}
          />
        </Pressable>
      )}
    </Pressable>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  body: { flex: 1, gap: 2 },
  username: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  subtitle: { fontSize: 13, color: colors.textMuted },
  time: { fontSize: 12, color: colors.textMuted, marginRight: 4 },
  action: { padding: 4 },
});