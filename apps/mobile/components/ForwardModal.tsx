import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Room } from '@messenger/shared';
import { useChats } from '../lib/chats-context';
import { errorMessage } from '../lib/error-message';
import { toInitials } from '../lib/format';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';
import { Avatar } from './Avatar';

interface Props {
  visible: boolean;
  /** Сообщения, которые пересылаем (в порядке ленты). */
  messageIds: string[];
  currentRoomId: string;
  onClose: () => void;
  onForward: (
    messageId: string,
    toRoomId: string,
    caption?: string,
  ) => Promise<void>;
}

function roomLabel(room: Room): string {
  if (room.type === 'general') return room.name ?? 'general';
  if (room.type === 'group') return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/** Выбор чата и необязательной подписи для пересылки одного или нескольких сообщений. */
export function ForwardModal({
  visible,
  messageIds,
  currentRoomId,
  onClose,
  onForward,
}: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { rooms } = useChats();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setCaption('');
      setError(null);
      setBusyId(null);
    }
  }, [visible, messageIds.length]);

  const targets = rooms.filter((r) => r.id !== currentRoomId);

  const pick = async (roomId: string) => {
    if (busyId || messageIds.length === 0) return;
    setBusyId(roomId);
    setError(null);
    try {
      const clean = caption.trim() || undefined;
      for (let i = 0; i < messageIds.length; i += 1) {
        await onForward(messageIds[i], roomId, i === 0 ? clean : undefined);
      }
      setBusyId(null);
      onClose();
    } catch (e: unknown) {
      setBusyId(null);
      setError(errorMessage(e, 'Не удалось переслать'));
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={busyId ? undefined : onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={busyId ? undefined : onClose}
      >
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {messageIds.length > 1
                ? `Переслать сообщений: ${messageIds.length}`
                : 'Переслать сообщение'}
            </Text>
            <Pressable onPress={onClose} hitSlop={10} disabled={!!busyId}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.label}>Подпись (необязательно)</Text>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Добавить комментарий к пересылке…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={4000}
            editable={!busyId}
            multiline
          />

          {targets.length === 0 ? (
            <Text style={styles.empty}>
              Нет других чатов, куда можно переслать.
            </Text>
          ) : (
            <ScrollView style={styles.list}>
              {targets.map((room) => {
                const label = roomLabel(room);
                return (
                  <Pressable
                    key={room.id}
                    onPress={() => void pick(room.id)}
                    disabled={!!busyId}
                    style={styles.row}
                  >
                    <Avatar
                      initials={toInitials(label)}
                      size={40}
                      avatarUrl={room.peer?.avatarUrl ?? null}
                    />
                    <Text style={styles.rowName} numberOfLines={1}>
                      {label}
                    </Text>
                    {busyId === room.id ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {!!error && <Text style={styles.error}>{error}</Text>}

          <Pressable
            onPress={onClose}
            disabled={!!busyId}
            style={styles.cancelBtn}
          >
            <Text style={styles.cancelText}>Отмена</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 18,
    },
    card: {
      width: '100%',
      maxWidth: 440,
      maxHeight: '82%',
      backgroundColor: colors.bgWhite,
      borderRadius: 20,
      padding: 18,
      gap: 10,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
    label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    input: {
      borderWidth: 1,
      borderColor: colors.borderColor,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 14,
      color: colors.textPrimary,
      backgroundColor: colors.primaryBg,
      minHeight: 54,
      textAlignVertical: 'top',
    },
    list: { maxHeight: 280 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderColor,
    },
    rowName: {
      flex: 1,
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    empty: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 18,
    },
    error: { fontSize: 13, color: colors.danger },
    cancelBtn: {
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.primaryBg,
    },
    cancelText: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  });
