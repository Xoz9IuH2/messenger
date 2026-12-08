import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { colors } from '../theme/colors';

interface Props {
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername?: string;
}

export function MessageBubble({
  text,
  time,
  outgoing,
  authorUsername,
}: Props) {
  const showAuthor = !outgoing && !!authorUsername;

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
      <View
        style={[styles.bubble, outgoing ? styles.outBubble : styles.inBubble]}
      >
        <Text style={[styles.text, outgoing ? styles.outText : styles.inText]}>
          {text}
        </Text>
        <Text style={[styles.time, outgoing ? styles.outTime : styles.inTime]}>
          {time}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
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

  text: { fontSize: 15, lineHeight: 20 },
  inText: { color: colors.textPrimary },
  outText: { color: '#fff' },

  time: { fontSize: 11, marginTop: 4, alignSelf: 'flex-end' },
  inTime: { color: colors.textMuted },
  outTime: { color: '#ede9fe' },
});