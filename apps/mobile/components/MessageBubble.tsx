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
  /** Снимок сообщения, на которое отвечают. */
  replyTo?: { authorUsername: string; text: string } | null;
  /** true — сообщение меняли, показываем пометку. */
  edited?: boolean;
  /** Показано оптимистично, ждём подтверждения сервером. */
  pending?: boolean;
  /** Отправка не удалась — тап повторяет. */
  failed?: boolean;
  /** Статус доставки/прочтения для исходящих. */
  deliveredAt?: string | null;
  readAt?: string | null;
  /** Вложение (простое отображение). */
  attachmentName?: string | null;
  /** Реакции. */
  reactions?: { emoji: string; count: number; mine: boolean }[];
  /** Переслано от. */
  forwardedFrom?: string | null;
  onRetry?: () => void;
  onLongPress?: () => void;
}

export function MessageBubble({
  text,
  time,
  outgoing,
  authorUsername,
  replyTo,
  edited,
  pending,
  failed,
  deliveredAt,
  readAt,
  attachmentName,
  reactions,
  forwardedFrom,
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
          {forwardedFrom ? (
            <Text style={[styles.replyText, outgoing ? styles.outTime : styles.inTime]} numberOfLines={1}>
              ↗ Переслано от @{forwardedFrom}
            </Text>
          ) : null}
          {replyTo ? (
            <View
              style={[
                styles.reply,
                outgoing ? styles.replyOut : styles.replyIn,
              ]}
            >
              <Text
                style={[styles.replyAuthor, outgoing ? styles.outText : styles.inText]}
                numberOfLines={1}
              >
                @{replyTo.authorUsername}
              </Text>
              <Text
                style={[
                  styles.replyText,
                  outgoing ? styles.outTime : styles.inTime,
                ]}
                numberOfLines={1}
              >
                {replyTo.text}
              </Text>
            </View>
          ) : null}
          {attachmentName ? (
            <Text style={[styles.replyText, outgoing ? styles.outTime : styles.inTime]} numberOfLines={1}>
              📎 {attachmentName}
            </Text>
          ) : null}
          {text ? <Text style={[styles.text, outgoing ? styles.outText : styles.inText]}>{text}</Text> : null}
          {reactions && reactions.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
              {reactions.map((r) => (
                <Text key={r.emoji} style={[styles.replyText, outgoing ? styles.outTime : styles.inTime]}>
                  {r.emoji} {r.count}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={styles.meta}>
            {status}
            {edited ? (
              <Text
                style={[styles.edited, outgoing ? styles.outTime : styles.inTime]}
              >
                изменено
              </Text>
            ) : null}
            <Text
              style={[styles.time, outgoing ? styles.outTime : styles.inTime]}
            >
              {time}{outgoing && !pending && !failed ? (readAt ? ' ✓✓' : deliveredAt ? ' ✓✓' : ' ✓') : ''}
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
  edited: { fontSize: 10, fontStyle: 'italic', opacity: 0.85 },
  reply: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    marginBottom: 6,
    gap: 1,
  },
  replyIn: { borderLeftColor: colors.primary },
  replyOut: { borderLeftColor: 'rgba(255,255,255,0.7)' },
  replyAuthor: { fontSize: 12, fontWeight: '700' },
  replyText: { fontSize: 12 },
});
