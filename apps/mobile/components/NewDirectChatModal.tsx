import { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthInput } from './AuthInput';
import { PrimaryButton } from './PrimaryButton';
import { apiRequest } from '../lib/api';
import { errorMessage } from '../lib/error-message';
import { getToken } from '../lib/auth-storage';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';
import type { Room } from '@messenger/shared';

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreated: (room: Room) => void;
}

export function NewDirectChatModal({ visible, onClose, onCreated }: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setUsername('');
    setError(null);
    setLoading(false);
  };

  const handleClose = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const handleCreate = async () => {
    const trimmed = username.trim();
    if (!trimmed) {
      setError('Введите username');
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
      const room = await apiRequest<Room>('/rooms/direct', {
        method: 'POST',
        body: { username: trimmed },
        token,
      });
      reset();
      onCreated(room);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось создать чат'));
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
              <Text style={styles.title}>Новый чат</Text>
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
              Введите username пользователя, с которым хотите начать диалог.
            </Text>

            <View style={styles.inputWrap}>
              <AuthInput
                icon="at-outline"
                placeholder="username"
                autoCapitalize="none"
                autoCorrect={false}
                value={username}
                onChangeText={(t) => {
                  setUsername(t);
                  if (error) setError(null);
                }}
              />
            </View>

            {!!error && <Text style={styles.error}>{error}</Text>}

            <PrimaryButton
              label="Начать чат"
              onPress={handleCreate}
              loading={loading}
            />

            {loading && (
              <View style={styles.hintRow}>
                <ActivityIndicator size="small" color={colors.textMuted} />
                <Text style={styles.hint}>Ищем пользователя…</Text>
              </View>
            )}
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
  inputWrap: { marginTop: 4 },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  hint: { fontSize: 12, color: colors.textMuted },
});