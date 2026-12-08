import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Limits,
  RoomType,
  type AuthUser,
  type Room,
  type UserPreview,
} from '@messenger/shared';
import { SearchBar } from '../../components/SearchBar';
import { PrimaryButton } from '../../components/PrimaryButton';
<<<<<<< HEAD
import { ConfirmModal } from '../../components/ConfirmModal';
=======
>>>>>>> origin/main
import { useChats } from '../../lib/chats-context';
import { apiRequest } from '../../lib/api';
import { getUser } from '../../lib/auth-storage';
import { toInitials, formatPreviewTime, stripAt } from '../../lib/format';
import type { ThemeColors } from '../../theme/colors';
import { useStyles, useThemeColors } from '../../theme/theme';

type SearchState =
  | { kind: 'idle' }
  | { kind: 'typing' }
  | { kind: 'loading' }
  | { kind: 'found'; user: UserPreview }
  | { kind: 'not_found' }
  | { kind: 'self' }
  | { kind: 'error'; message: string };

export default function UsersScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
<<<<<<< HEAD
  const [pendingDelete, setPendingDelete] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
=======
  const [myUsername, setMyUsername] = useState('');
>>>>>>> origin/main

  const { rooms, setActiveRoom, reload } = useChats();
  const [myUsername, setMyUsername] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const me = await getUser<AuthUser>();
      if (mounted) setMyUsername(me?.username ?? null);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Свой ник нужен, чтобы не предлагать написать самому себе.
  useEffect(() => {
    (async () => {
      const me = await getUser<AuthUser>();
      if (me) setMyUsername(me.username);
    })();
  }, []);

  const myUsers = rooms.filter(
    (r) => r.type === RoomType.Private && r.peer,
  );

  const cleaned = stripAt(query);

  useEffect(() => {
    if (cleaned.length === 0) {
      setState({ kind: 'idle' });
      return;
    }
    if (cleaned.length < Limits.searchMinQuery) {
      setState({ kind: 'typing' });
      return;
    }
    if (myUsername && cleaned.toLowerCase() === myUsername.toLowerCase()) {
      setState({ kind: 'self' });
      return;
    }

    setState({ kind: 'typing' });
    let cancelled = false;

    const timer = setTimeout(async () => {
      setState({ kind: 'loading' });
      try {
        const users = await apiRequest<UserPreview[]>(
          `/users?q=${encodeURIComponent(cleaned)}`,
        );
        if (cancelled) return;
        if (users.length === 0) setState({ kind: 'not_found' });
        else setState({ kind: 'found', user: users[0] });
      } catch (err) {
        if (cancelled) return;
        setState({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Ошибка поиска',
        });
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleaned, myUsername]);

  const startChat = useCallback(
    async (username: string) => {
      setCreating(true);
      setCreateError(null);
      try {
        const room = await apiRequest<Room>('/rooms/direct', {
          method: 'POST',
          body: { username },
        });
<<<<<<< HEAD
        await reload(true, room.id);
=======
        await reload(false, room.id);
>>>>>>> origin/main
        setActiveRoom(room);
        setQuery('');
        setState({ kind: 'idle' });
        router.push(`/chat/${room.id}`);
      } catch (err) {
        setCreateError(
          err instanceof Error ? err.message : 'Не удалось открыть личку',
        );
      } finally {
        setCreating(false);
      }
    },
    [reload, setActiveRoom],
  );

  const openDelete = useCallback((room: Room) => {
    setDeleteError(null);
    setPendingDelete(room);
  }, []);

  const closeDelete = useCallback(() => {
    if (deleting) return;
    setPendingDelete(null);
    setDeleteError(null);
  }, [deleting]);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiRequest<void>(`/rooms/${pendingDelete.id}`, {
        method: 'DELETE',
      });
      setPendingDelete(null);
      await reload();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Не удалось удалить',
      );
    } finally {
      setDeleting(false);
    }
  }, [pendingDelete, reload]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Пользователи</Text>
            <Text style={styles.subtitle}>
              Найдите собеседника по @username
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.searchWrap}>
            <SearchBar
              placeholder="Поиск по @username"
              value={query}
              onChangeText={setQuery}
            />
          </View>

          {state.kind === 'loading' ? (
            <View style={styles.stateBox}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : state.kind === 'not_found' ? (
            <Text style={styles.hint}>Пользователь не найден</Text>
          ) : state.kind === 'self' ? (
            <Text style={styles.hint}>Нельзя написать самому себе 🙃</Text>
          ) : state.kind === 'error' ? (
            <Text style={styles.error}>{state.message}</Text>
          ) : state.kind === 'found' ? (
            <View style={styles.foundBox}>
              <View style={styles.foundRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {toInitials(state.user.username)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.foundName}>
                    @{state.user.username}
                  </Text>
                  <Text style={styles.foundHint}>
                    Нажмите, чтобы написать
                  </Text>
                </View>
              </View>
              <PrimaryButton
                label="Написать"
                onPress={() => void startChat(state.user.username)}
                loading={creating}
              />
              {!!createError && (
                <Text style={styles.error}>{createError}</Text>
              )}
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>МОИ ПОЛЬЗОВАТЕЛИ</Text>

          {myUsers.length === 0 ? (
            <Text style={styles.hint}>
              Пока ни с кем не переписывались. Найдите пользователя через
              поиск выше.
            </Text>
          ) : (
            myUsers.map((room) => {
              const username = room.peer?.username ?? '';
              return (
                <View key={room.id} style={styles.userRow}>
                  <Pressable
                    style={styles.userRowPress}
                    onPress={() => {
                      setActiveRoom(room);
                      router.push(`/chat/${room.id}`);
                    }}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {toInitials(username)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.userRowTitle}>
                        <Text style={styles.userRowName} numberOfLines={1}>
                          @{username}
                        </Text>
                        <Text style={styles.userRowTime}>
                          {formatPreviewTime(room.lastMessage?.createdAt)}
                        </Text>
                      </View>
                      <Text style={styles.userRowPreview} numberOfLines={1}>
                        {room.lastMessage?.text ?? 'Нет сообщений'}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => openDelete(room)}
                    style={styles.deleteBtn}
                  >
                    <Ionicons
                      name="close-outline"
                      size={22}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={pendingDelete !== null}
        title="Удалить пользователя?"
        message={
          pendingDelete
            ? `Переписка с @${pendingDelete.peer?.username ?? 'пользователем'} будет удалена у обоих участников.`
            : undefined
        }
        confirmLabel="Удалить"
        destructive
        loading={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={closeDelete}
      />
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  searchWrap: { marginBottom: 12 },
  stateBox: { paddingVertical: 16, alignItems: 'center' },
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
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginTop: 24,
    marginBottom: 8,
  },
  foundBox: {
    marginTop: 8,
    gap: 12,
    backgroundColor: colors.bgWhite,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderColor,
    padding: 12,
  },
  foundRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foundName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  foundHint: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  userRowPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  userRowTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  userRowName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  userRowTime: { fontSize: 11, color: colors.textMuted },
  userRowPreview: { fontSize: 13, color: colors.textMuted },
  deleteBtn: { padding: 6 },
});