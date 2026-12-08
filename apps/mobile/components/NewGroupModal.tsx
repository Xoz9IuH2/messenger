import { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Limits, type Room } from '@messenger/shared';
import { AuthInput } from './AuthInput';
import { PrimaryButton } from './PrimaryButton';
import { apiRequest } from '../lib/api';
import { errorMessage } from '../lib/error-message';
import { getToken } from '../lib/auth-storage';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreated: (room: Room) => void;
}

/** Разбирает строку имён в список username: режем по пробелам/запятым. */
function parseUsernames(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((part) => part.trim().replace(/^@+/, '').toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function NewGroupModal({ visible, onClose, onCreated }: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const [name, setName] = useState('');
  const [members, setMembers] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setMembers('');
    setError(null);
    setLoading(false);
  };

  const handleClose = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const usernames = parseUsernames(members);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Введите название группы');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError('Нужно войти');
        return;
      }
      const room = await apiRequest<Room>('/rooms/group', {
        method: 'POST',
        body: { name: trimmed, memberUsernames: usernames },
        token,
      });
      reset();
      onCreated(room);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось создать группу'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.centered}
        >
          <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>Новая группа</Text>
              <Pressable
                onPress={handleClose}
                hitSlop={10}
                disabled={loading}
              >
                <Ionicons
                  name="close"
                  size={22}
                  color={colors.textMuted}
                />
              </Pressable>
            </View>

            <Text style={styles.subtitle}>
              Дайте группе название. Участников можно добавить сразу или позже.
            </Text>

            <AuthInput
              icon="people-outline"
              placeholder="Название группы"
              value={name}
              maxLength={Limits.groupNameMax}
              onChangeText={(t) => {
                setName(t);
                if (error) setError(null);
              }}
            />

            <AuthInput
              icon="at-outline"
              placeholder="Участники через пробел: @bob @dave"
              autoCapitalize="none"
              autoCorrect={false}
              value={members}
              onChangeText={(t) => {
                setMembers(t);
                if (error) setError(null);
              }}
            />
            <Text style={styles.hint}>
              {usernames.length > 0
                ? `Будет добавлено: ${usernames.length}`
                : 'Можно оставить пустым'}
            </Text>

            {!!error && <Text style={styles.error}>{error}</Text>}

            <PrimaryButton
              label="Создать"
              onPress={handleCreate}
              loading={loading}
            />
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.bgWhite,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
  hint: { fontSize: 12, color: colors.textMuted },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
