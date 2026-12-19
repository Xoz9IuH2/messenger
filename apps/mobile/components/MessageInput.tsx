import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Limits } from '@messenger/shared';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props {
  onSend: (text: string) => void;
  /** Заголовок строки контекста (ответ/редактирование) или null. */
  contextTitle?: string | null;
  /** Текст цитаты в строке контекста. */
  contextText?: string | null;
  /** Закрыть контекст (крестик). */
  onCancelContext?: () => void;
  /** Ключ-триггер подстановки текста в поле (при редактировании). */
  draftKey?: string | null;
  /** Текст, который подставляем при смене draftKey. */
  draftText?: string;
  /** Сигнал набора текста для typing indicator. */
  onTyping?: (isTyping: boolean) => void;
}

export function MessageInput({
  onSend,
  contextTitle,
  contextText,
  onCancelContext,
  draftKey,
  draftText,
  onTyping,
}: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const [text, setText] = useState('');
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  // Редактирование: подставляем текст сообщения в поле.
  useEffect(() => {
    if (draftKey) setText(draftText ?? '');
  }, [draftKey, draftText]);

  const trimmed = text.trim();
  const disabled = !trimmed;
  // Показываем счётчик только у длинных сообщений, чтобы не шуметь.
  const showCounter = text.length > Limits.messageMax - 500;

  const handleSend = () => {
    if (!trimmed) return;
    onSend(trimmed);
    setText('');
    onTyping?.(false);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {contextTitle ? (
        <View style={styles.context}>
          <View style={styles.contextBody}>
            <Text style={styles.contextTitle} numberOfLines={1}>
              {contextTitle}
            </Text>
            {contextText ? (
              <Text style={styles.contextText} numberOfLines={1}>
                {contextText}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={onCancelContext}
            hitSlop={8}
            style={styles.contextCancel}
            accessibilityLabel="Отменить"
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.container}>
        <View style={styles.inputWrap}>
          <TextInput
            value={text}
            onChangeText={(v) => { setText(v); onTyping?.(v.trim().length > 0); }}
            placeholder="Сообщение"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            multiline
            maxLength={Limits.messageMax}
          />
          {showCounter ? (
            <Text
              style={[
                styles.counter,
                text.length >= Limits.messageMax && styles.counterFull,
              ]}
            >
              {text.length}/{Limits.messageMax}
            </Text>
          ) : null}
        </View>

        <AnimatedPressable
          onPressIn={() => (scale.value = withSpring(0.9))}
          onPressOut={() => (scale.value = withSpring(1))}
          onPress={handleSend}
          disabled={disabled}
          style={[
            styles.sendBtn,
            disabled && { backgroundColor: colors.borderColor },
            animStyle,
          ]}
        >
          <Ionicons name="paper-plane" size={20} color="#fff" />
        </AnimatedPressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  context: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.primaryBg,
    borderTopWidth: 1,
    borderTopColor: colors.borderColor,
  },
  contextBody: { flex: 1, minWidth: 0 },
  contextTitle: { fontSize: 12, fontWeight: '700', color: colors.primary },
  contextText: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  contextCancel: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.bgWhite,
    borderTopWidth: 1,
    borderTopColor: colors.borderColor,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    backgroundColor: colors.primaryBg,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 40,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.textPrimary,
    padding: 0,
    maxHeight: 100,
  },
  counter: {
    fontSize: 11,
    color: colors.textMuted,
    paddingBottom: 2,
  },
  counterFull: { color: colors.danger },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
