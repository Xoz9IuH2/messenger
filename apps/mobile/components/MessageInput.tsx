import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { Limits, type Attachment } from '@messenger/shared';
import { formatDuration, formatSize } from '../lib/format';
import { findSticker, stickerImage } from '../lib/stickers';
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
  /** Режим редактирования: вложения и запись недоступны. */
  isEditing?: boolean;
  onAttachPress?: () => void;
  onStickerPress?: () => void;
  /** Уже загруженное вложение, ждущее отправки. */
  pendingAttachment?: Attachment | null;
  onRemoveAttachment?: () => void;
  /** Выбранный стикер, ждущий отправки. */
  pendingStickerId?: string | null;
  onRemoveSticker?: () => void;
  uploading?: boolean;
  /** Прогресс загрузки вложения в процентах (0–100). */
  uploadProgress?: number;
  uploadError?: string | null;
  /** Идёт запись голосового. */
  recording?: boolean;
  recordingMs?: number;
  onStartRecording?: () => void;
  onCancelRecording?: () => void;
  onSendRecording?: () => void;
  stickersOpen?: boolean;
}

export function MessageInput({
  onSend,
  contextTitle,
  contextText,
  onCancelContext,
  draftKey,
  draftText,
  onTyping,
  isEditing,
  onAttachPress,
  onStickerPress,
  pendingAttachment,
  onRemoveAttachment,
  pendingStickerId,
  onRemoveSticker,
  uploading,
  uploadProgress,
  uploadError,
  recording,
  recordingMs,
  onStartRecording,
  onCancelRecording,
  onSendRecording,
  stickersOpen,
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
  const hasPending = !!pendingAttachment || !!pendingStickerId;
  const canSend =
    (trimmed.length > 0 || hasPending) && !uploading && !recording;
  const showSend = trimmed.length > 0 || hasPending || !!uploading || !!recording;
  // Показываем счётчик только у длинных сообщений, чтобы не шуметь.
  const showCounter = text.length > Limits.messageMax - 500;
  const stickerDef = pendingStickerId ? findSticker(pendingStickerId) : undefined;
  const stickerSource = pendingStickerId ? stickerImage(pendingStickerId) : undefined;
  const attachDisabled = !!uploading || !!isEditing || !!recording;

  const handleSend = () => {
    if (!canSend) return;
    if (isEditing && !trimmed) return;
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

      {uploading || pendingAttachment || pendingStickerId || uploadError ? (
        <View style={styles.pendingBar}>
          {uploading ? (
            <View style={styles.pendingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.pendingName}>
                Загрузка вложения…{uploadProgress ? ` ${uploadProgress}%` : ''}
              </Text>
            </View>
          ) : null}
          {pendingAttachment ? (
            <View style={styles.pendingChip}>
              <Ionicons
                name={
                  pendingAttachment.kind === 'voice'
                    ? 'mic-outline'
                    : pendingAttachment.mime.startsWith('image/')
                      ? 'image-outline'
                      : pendingAttachment.mime.startsWith('video/')
                        ? 'videocam-outline'
                        : pendingAttachment.mime.startsWith('audio/')
                          ? 'musical-notes-outline'
                          : 'document-attach-outline'
                }
                size={18}
                color={colors.primary}
              />
              <Text style={styles.pendingName} numberOfLines={1}>
                {pendingAttachment.name}
              </Text>
              <Text style={styles.pendingMeta}>
                {pendingAttachment.kind === 'voice'
                  ? 'голосовое'
                  : formatSize(pendingAttachment.size)}
              </Text>
              {onRemoveAttachment ? (
                <Pressable
                  onPress={onRemoveAttachment}
                  hitSlop={8}
                  style={styles.pendingRemove}
                  accessibilityLabel="Убрать вложение"
                >
                  <Ionicons name="close" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {pendingStickerId ? (
            <View style={styles.pendingChip}>
              {stickerSource ? (
                <Image source={stickerSource} style={styles.pendingSticker} resizeMode="contain" />
              ) : (
                <Ionicons name="happy-outline" size={18} color={colors.primary} />
              )}
              <Text style={styles.pendingName} numberOfLines={1}>
                Стикер: {stickerDef?.name ?? pendingStickerId}
              </Text>
              {onRemoveSticker ? (
                <Pressable
                  onPress={onRemoveSticker}
                  hitSlop={8}
                  style={styles.pendingRemove}
                  accessibilityLabel="Убрать стикер"
                >
                  <Ionicons name="close" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {uploadError ? (
            <Text style={styles.pendingError}>{uploadError}</Text>
          ) : null}
        </View>
      ) : null}

      {recording ? (
        <View style={styles.recordingBar}>
          <View style={styles.recordingDot} />
          <Text style={styles.recordingTime}>
            {formatDuration(recordingMs ?? 0)}
          </Text>
          <Text style={styles.recordingHint} numberOfLines={1}>
            Идёт запись голосового…
          </Text>
          <Pressable
            onPress={onCancelRecording}
            style={[styles.recordingBtn, styles.recordingCancel]}
            accessibilityLabel="Отменить запись"
          >
            <Ionicons name="trash-outline" size={20} color={colors.textPrimary} />
          </Pressable>
          <Pressable
            onPress={onSendRecording}
            style={[styles.recordingBtn, styles.recordingSend]}
            accessibilityLabel="Отправить голосовое"
          >
            <Ionicons name="paper-plane" size={18} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <View style={styles.container}>
          <Pressable
            onPress={onAttachPress}
            disabled={attachDisabled}
            style={[styles.roundBtn, attachDisabled && styles.roundBtnDisabled]}
            accessibilityLabel="Прикрепить файл"
          >
            <Ionicons name="add" size={24} color={colors.textPrimary} />
          </Pressable>

          <Pressable
            onPress={onStickerPress}
            disabled={attachDisabled}
            style={[
              styles.roundBtn,
              stickersOpen && styles.roundBtnActive,
              attachDisabled && styles.roundBtnDisabled,
            ]}
            accessibilityLabel="Стикеры"
          >
            <Ionicons
              name="happy-outline"
              size={21}
              color={stickersOpen ? '#fff' : colors.textPrimary}
            />
          </Pressable>

          <View style={styles.inputWrap}>
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v);
                onTyping?.(v.trim().length > 0);
              }}
              placeholder={isEditing ? 'Изменить сообщение...' : 'Сообщение'}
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

          {showSend ? (
            <AnimatedPressable
              onPressIn={() => (scale.value = withSpring(0.9))}
              onPressOut={() => (scale.value = withSpring(1))}
              onPress={handleSend}
              disabled={!canSend}
              style={[
                styles.sendBtn,
                !canSend && { backgroundColor: colors.borderColor },
                animStyle,
              ]}
              accessibilityLabel="Отправить"
            >
              {uploading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="paper-plane" size={20} color="#fff" />
              )}
            </AnimatedPressable>
          ) : (
            <Pressable
              onPress={onStartRecording}
              disabled={attachDisabled}
              style={[
                styles.sendBtn,
                attachDisabled && styles.roundBtnDisabled,
              ]}
              accessibilityLabel="Записать голосовое"
            >
              <Ionicons name="mic" size={20} color="#fff" />
            </Pressable>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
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
    pendingBar: {
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: colors.primaryBg,
      borderTopWidth: 1,
      borderTopColor: colors.borderColor,
    },
    pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pendingChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      backgroundColor: colors.bgWhite,
      borderWidth: 1,
      borderColor: colors.borderColor,
    },
    pendingSticker: { width: 28, height: 28 },
    pendingName: {
      flexShrink: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    pendingMeta: { fontSize: 11, color: colors.textMuted },
    pendingRemove: {
      marginLeft: 'auto',
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pendingError: { fontSize: 12, color: colors.danger },
    container: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 10,
      backgroundColor: colors.bgWhite,
      borderTopWidth: 1,
      borderTopColor: colors.borderColor,
    },
    roundBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryBg,
      marginBottom: 1,
    },
    roundBtnActive: { backgroundColor: colors.primary },
    roundBtnDisabled: { opacity: 0.4 },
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
    recordingBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.bgWhite,
      borderTopWidth: 1,
      borderTopColor: colors.borderColor,
    },
    recordingDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.danger,
    },
    recordingTime: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    recordingHint: {
      flex: 1,
      fontSize: 12,
      color: colors.textMuted,
    },
    recordingBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recordingCancel: { backgroundColor: colors.primaryBg },
    recordingSend: { backgroundColor: colors.primary },
  });
