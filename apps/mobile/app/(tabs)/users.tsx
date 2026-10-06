import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { SearchBar } from '../../components/SearchBar';
import { PrimaryButton } from '../../components/PrimaryButton';
import { UserRow } from '../../components/UserRow';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  useUserSearch,
  useContacts,
  createDirectRoom,
  leaveContact,
  type ContactItem,
} from '../../hooks/useUsers';
import { colors } from '../../theme/colors';
import { errorMessage } from '../../lib/error-message';

export default function UsersScreen() {
  const [query, setQuery] = useState('');
  const { state: searchState } = useUserSearch(query);
  const { contacts, loading: contactsLoading, error: contactsError, reload } =
    useContacts();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<ContactItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
    console.log('[UsersScreen] render, contacts:', contacts.length);   // ← ЛОГ 4


  const handleStartChat = useCallback(async (username: string) => {
    setCreating(true);
    setCreateError(null);
    try {
      const room = await createDirectRoom(username);
      setQuery('');
      router.push(`/chat/${room.id}`);
    } catch (e: unknown) {
      setCreateError(errorMessage(e, 'Не удалось создать чат'));
    } finally {
      setCreating(false);
    }
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await leaveContact({ id: pendingDelete.roomId });
      setPendingDelete(null);
      await reload();
    } catch (e: unknown) {
      setDeleteError(errorMessage(e, 'Не удалось удалить контакт'));
    } finally {
      setDeleting(false);
    }
  }, [pendingDelete, reload]);

  const searchBlock = useMemo(() => {
    switch (searchState.kind) {
      case 'idle':
      case 'typing':
        return null;
      case 'loading':
        return (
          <View style={styles.stateBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        );
      case 'self':
        return <Text style={styles.hint}>Нельзя написать себе же</Text>;
      case 'not_found':
        return <Text style={styles.hint}>Пользователь не найден</Text>;
      case 'error':
        return <Text style={styles.error}>{searchState.message}</Text>;
      case 'found':
        return (
          <View style={styles.foundBox}>
            <UserRow
              username={searchState.user.username}
              subtitle="Нажмите, чтобы написать"
            />
            <PrimaryButton
              label="Написать"
              onPress={() => handleStartChat(searchState.user.username)}
              loading={creating}
            />
            {!!createError && <Text style={styles.error}>{createError}</Text>}
          </View>
        );
    }
  }, [searchState, creating, createError, handleStartChat]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Пользователи</Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.sectionTitle}>НАЙТИ ПОЛЬЗОВАТЕЛЯ</Text>
          <SearchBar
            placeholder="Введите @username"
            value={query}
            onChangeText={setQuery}
          />
          {searchBlock}

          <Text style={[styles.sectionTitle, { marginTop: 28 }]}>
            МОИ КОНТАКТЫ
          </Text>

          {contactsLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : contactsError ? (
            <Text style={styles.error}>{contactsError}</Text>
          ) : contacts.length === 0 ? (
            <Text style={styles.hint}>
              Пока ни с кем не переписывались. Найдите пользователя через поиск
              выше.
            </Text>
          ) : (
            contacts.map((c) => (
              <UserRow
                key={c.roomId}
                username={c.peer.username}
                subtitle={c.lastMessageText || 'Нет сообщений'}
                time={c.lastMessageAt ? formatTime(c.lastMessageAt) : ''}
                onPress={() => router.push(`/chat/${c.roomId}`)}
                rightAction={{
                  icon: 'close-outline',
                  onPress: () => setPendingDelete(c),
                }}
              />
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={!!pendingDelete}
        title="Удалить контакт?"
        message={
          pendingDelete
            ? `Переписка с @${pendingDelete.peer.username} будет удалена у обоих участников.`
            : ''
        }
        error={deleteError}
        confirmLabel="Удалить"
        cancelLabel="Отмена"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setPendingDelete(null);
          setDeleteError(null);
        }}
      />
    </SafeAreaView>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (sameDay) {
    return `${d.getHours().toString().padStart(2, '0')}:${d
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;
  }
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  stateBox: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  hint: {
    fontSize: 14,
    color: colors.textMuted,
    paddingVertical: 12,
    lineHeight: 20,
  },
  error: {
    fontSize: 13,
    color: colors.danger,
    paddingVertical: 8,
  },
  foundBox: {
    marginTop: 12,
    gap: 12,
    backgroundColor: colors.bgWhite,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderColor,
    padding: 12,
  },
});