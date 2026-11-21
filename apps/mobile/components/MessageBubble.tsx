import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { ThemeColors } from '../theme/colors';
import { useStyles } from '../theme/theme';

interface Props {
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername?: string;
  /** Показано оптимистично, ждём подтверждения сервером. */
  pending?: boolean;
  /** Отправка не удалась — тап повторяет. */
  failed?: boolean;
  onRetry?: () => void;
  onLongPress?: () => void;
}

export function MessageBubble({
  text,
  time,
  outgoing,
  authorUsername,
  pending,
  failed,
  onRetry,
  onLongPress,
}: Props) {
  const styles = useStyles(stylesFor);
  const showAuthor = !outgoing && !!authorUsername;

  const status = pending ? (
    <Ionicons name="time-outline" size={12} color="#ede9fe" />
  ) : failed ? (
    <Pressable onPress={onRetry} hitSlop={8} style={styles.retry}>
      <Ionicons name="alert-circle" size={14} color="#fecaca" />
      <Text style={styles.retryText}>Повторить</Text>
    </Pressable>
  ) : null;

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      style={[styles.wrap, outgoing ? styles.outWrap : styles.inWrap]}
    >
      {showAuthor && (
        <Text style={styles.author} numberOfLines={1}>
          @{authorUsername}
        </Text>
      )}
      <Pressable onLongPress={onLongPress} delayLongPress={350}>
        <View
          style={[
            styles.bubble,
            outgoing ? styles.outBubble : styles.inBubble,
            failed && styles.failedBubble,
          ]}
        >
          <Text style={[styles.text, outgoing ? styles.outText : styles.inText]}>
            {text}
          </Text>
          <View style={styles.meta}>
            {status}
            <Text
              style={[styles.time, outgoing ? styles.outTime : styles.inTime]}
            >
              {time}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  wrap: {
    marginVertical: 4,
    maxWidth: '80%',
  },
  inWrap: { alignSelf: 'flex-start' },
  outWrap: { alignSelf: 'flex-end' },

  author: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primary,
    marginLeft: 12,
    marginBottom: 2,
  },

  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
  },
  inBubble: {
    backgroundColor: colors.bgWhite,
    borderWidth: 1,
    borderColor: colors.borderColor,
    borderTopLeftRadius: 4,
  },
  outBubble: {
    backgroundColor: colors.primary,
    borderTopRightRadius: 4,
  },
  failedBubble: {
    backgroundColor: colors.danger,
  },

  text: { fontSize: 15, lineHeight: 20 },
  inText: { color: colors.textPrimary },
  outText: { color: '#fff' },

  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  retryText: { fontSize: 11, color: '#fecaca', fontWeight: '600' },
  time: { fontSize: 11 },
  inTime: { color: colors.textMuted },
  outTime: { color: '#ede9fe' },
});
