import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import { Avatar } from '../../components/Avatar';
import { MessageBubble } from '../../components/MessageBubble';
import { MessageInput } from '../../components/MessageInput';
import { ConfirmModal } from '../../components/ConfirmModal';
import { GroupInfoModal } from '../../components/GroupInfoModal';
import { useChatMessages, ChatMessage } from '../../hooks/useChats';
import { useChats } from '../../lib/chats-context';
import { usePresence } from '../../lib/presence-context';
import { toInitials } from '../../lib/format';
import type { ThemeColors } from '../../theme/colors';
import { useStyles, useThemeColors } from '../../theme/theme';

/** Насколько близко к низу считаем, что мы «внизу». */
const BOTTOM_THRESHOLD = 40;
/** Порог у верха, после которого догружаем историю. */
const TOP_THRESHOLD = 40;

/** Строка результата поиска сообщений по чату (ответ /messages/search). */
interface SearchResult {
  id: string;
  roomId: string;
  authorUsername: string;
  text: string;
}

export default function ChatScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isOnline } = usePresence();
  const {
    messages,
    chat,
    loading,
    loadingOlder,
    hasMore,
    error,
    deleted,
    typingUsers,
    sendMessage,
    retryMessage,
    loadOlder,
    editMessage,
    deleteMessage,
    toggleReaction,
    forwardMessage,
    emitTyping,
    reload,
  } = useChatMessages(String(id));
  const { markRead, reload: reloadChats, rooms } = useChats();

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const atBottomRef = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<ChatMessage | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const prevCountRef = useRef(0);
  const firstIdRef = useRef<string | null>(null);

  // Чат удалили (собеседник или мы) — выкидываем в список чатов.
  useEffect(() => {
    if (deleted) router.replace('/(tabs)');
  }, [deleted]);

  // Открытие чата = прочтение: обнуляем счётчик и отмечаем на сервере.
  useEffect(() => {
    markRead(String(id));
  }, [id, markRead]);

  // Реагируем на изменения списка: подгрузка истории сверху не должна дёргать
  // скролл, а новое сообщение — прокручивает к низу, только если мы там.
  useEffect(() => {
    const count = messages.length;
    const firstId = messages[0]?.id ?? null;
    const prevFirst = firstIdRef.current;
    const grew = count - prevCountRef.current;
    firstIdRef.current = firstId;
    prevCountRef.current = count;

    if (grew <= 0) return;
    const prepended = prevFirst !== null && prevFirst !== firstId;
    if (prepended) return;

    if (atBottomRef.current) {
      listRef.current?.scrollToEnd({ animated: true });
    } else {
      setUnread((u) => u + grew);
    }
  }, [messages]);

  const scrollToBottom = useCallback(() => {
    listRef.current?.scrollToEnd({ animated: true });
    setUnread(0);
  }, []);

  const cancelContext = useCallback(() => {
    setReplyTo(null);
    setEditing(null);
  }, []);

  const startReply = useCallback((m: ChatMessage) => {
    setEditing(null);
    setReplyTo(m);
  }, []);

  const startEdit = useCallback((m: ChatMessage) => {
    setReplyTo(null);
    setEditing(m);
  }, []);

  const handleSend = (text: string) => {
    if (editing) {
      void editMessage(editing.id, text);
      setEditing(null);
    } else {
      sendMessage(text, replyTo);
      setReplyTo(null);
    }
    requestAnimationFrame(() => scrollToBottom());
  };

  /** Долгий тап по сообщению: ответить, реакция, переслать, изменить/удалить. */
  const openActions = useCallback(
    (m: ChatMessage) => {
      if (m.pending || m.failed) return;
      type Btn = {
        text: string;
        onPress?: () => void;
        style?: 'default' | 'cancel' | 'destructive';
      };
      const otherRooms = rooms.filter((r) => r.id !== String(id)).slice(0, 3);
      const buttons: Btn[] = [
        { text: 'Ответить', onPress: () => startReply(m) },
        { text: '👍 Реакция', onPress: () => void toggleReaction(m.id, '👍') },
        { text: '❤️ Реакция', onPress: () => void toggleReaction(m.id, '❤️') },
        {
          text: 'Переслать…',
          onPress: () => {
            if (otherRooms.length === 0) {
              Alert.alert('Переслать', 'Нет других чатов для пересылки');
              return;
            }
            Alert.alert(
              'Переслать в…',
              undefined,
              [
                ...otherRooms.map((r) => ({
                  text: r.name ?? r.peer?.username ?? 'Чат',
                  onPress: () => { void forwardMessage(m.id, r.id).catch((e) => Alert.alert('Ошибка', String(e))); },
                })),
                { text: 'Отмена', style: 'cancel' as const },
              ],
            );
          },
        },
      ];
      if (m.outgoing) {
        buttons.push({ text: 'Изменить', onPress: () => startEdit(m) });
        buttons.push({
          text: 'Удалить',
          style: 'destructive',
          onPress: () => setPendingDelete(m),
        });
      }
      buttons.push({ text: 'Отмена', style: 'cancel' });
      Alert.alert('Сообщение', undefined, buttons);
    },
    [startEdit, startReply, toggleReaction, forwardMessage, rooms, id],
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const distanceFromBottom =
        contentSize.height - layoutMeasurement.height - contentOffset.y;
      const bottom = distanceFromBottom < BOTTOM_THRESHOLD;
      if (bottom !== atBottomRef.current) {
        atBottomRef.current = bottom;
        setAtBottom(bottom);
      }
      if (bottom) setUnread(0);
      if (contentOffset.y < TOP_THRESHOLD) void loadOlder();
    },
    [loadOlder],
  );

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteMessage(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }, [deleteMessage, pendingDelete]);

  const roomTitle = chat
    ? chat.type === 'private'
      ? chat.peer?.username ?? 'Личка'
      : chat.name ?? (chat.type === 'group' ? 'Группа' : 'Чат')
    : 'Чат';

  const initials = toInitials(roomTitle);

  const isPrivateChat = chat?.type === 'private';
  const isGroupChat = chat?.type === 'group';
  const peerOnline = isPrivateChat
    ? isOnline(chat?.id, chat?.peer?.id)
    : false;

  const runSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (q.length < 2) { setSearchResults([]); return; }
    try {
      const res = await apiRequest<SearchResult[]>(`/messages/search?q=${encodeURIComponent(q)}&limit=20`);
      // показываем только сообщения этого чата
      setSearchResults((res ?? []).filter((m) => m.roomId === String(id)));
    } catch {
      setSearchResults([]);
    }
  }, [searchQuery, id]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/(tabs)');
            }}
            hitSlop={10}
            style={styles.back}
          >
            <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
          </Pressable>

          <Avatar initials={initials || '?'} size={40} online={peerOnline} />

          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.name} numberOfLines={1}>
              {roomTitle}
            </Text>
            <Text style={[styles.status, peerOnline && styles.statusOnline]}>
              {typingUsers.length > 0
                ? (typingUsers.length === 1 ? `${typingUsers[0]} печатает…` : 'Печатают…')
                : isPrivateChat
                  ? peerOnline
                    ? 'в сети'
                    : 'не в сети'
                  : isGroupChat
                    ? 'групповой чат'
                    : 'общий чат'}
            </Text>
          </View>

          <Pressable
            onPress={() => { setSearchOpen((v) => !v); setSearchResults([]); setSearchQuery(''); }}
            hitSlop={10}
            style={styles.back}
            accessibilityLabel="Поиск"
          >
            <Ionicons name="search-outline" size={22} color={colors.textPrimary} />
          </Pressable>
          {isGroupChat ? (
            <Pressable
              onPress={() => setGroupOpen(true)}
              hitSlop={10}
              style={styles.back}
              accessibilityLabel="Участники группы"
            >
              <Ionicons
                name="people-outline"
                size={24}
                color={colors.textPrimary}
              />
            </Pressable>
          ) : null}
        </View>

        {searchOpen ? (
          <View style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.borderColor, backgroundColor: colors.bgWhite }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Поиск по сообщениям..."
                placeholderTextColor={colors.textMuted}
                style={{ flex: 1, backgroundColor: colors.primaryBg, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, color: colors.textPrimary }}
                onSubmitEditing={() => void runSearch()}
                returnKeyType="search"
              />
              <Pressable onPress={() => void runSearch()} style={{ padding: 8 }}>
                <Ionicons name="arrow-forward" size={20} color={colors.primary} />
              </Pressable>
            </View>
            {searchResults.length > 0 ? (
              <View style={{ maxHeight: 160 }}>
                {searchResults.slice(0, 5).map((m) => (
                  <Text key={m.id} numberOfLines={1} style={{ fontSize: 12, color: colors.textMuted, paddingVertical: 4 }}>
                    @{m.authorUsername}: {m.text}
                  </Text>
                ))}
              </View>
            ) : searchQuery.trim().length >= 2 ? (
              <Text style={{ fontSize: 12, color: colors.textMuted }}>Нажмите поиск для результатов</Text>
            ) : null}
          </View>
        ) : null}

        {error && !chat ? (
          <View style={styles.center}>
            <Ionicons
              name="cloud-offline-outline"
              size={44}
              color={colors.textMuted}
            />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={reload} style={styles.retryBtn}>
              <Text style={styles.retryText}>Повторить</Text>
            </Pressable>
          </View>
        ) : loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <View style={styles.flex}>
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(m) => m.id}
              renderItem={({ item }) => (
                <MessageBubble
                  text={item.text}
                  time={item.time}
                  outgoing={item.outgoing}
                  authorUsername={item.authorUsername}
                  replyTo={item.replyTo}
                  edited={item.edited}
                  pending={item.pending}
                  failed={item.failed}
                  deliveredAt={item.deliveredAt}
                  readAt={item.readAt}
                  attachmentName={item.attachment?.name ?? null}
                  reactions={(item.reactions ?? []).map((r) => ({ emoji: r.emoji, count: r.userIds.length, mine: false }))}
                  forwardedFrom={item.forwardedFrom?.authorUsername ?? null}
                  onRetry={() => retryMessage(item.id)}
                  onLongPress={() => openActions(item)}
                />
              )}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={handleScroll}
              maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
              ListHeaderComponent={
                hasMore ? (
                  <Pressable
                    onPress={() => void loadOlder()}
                    disabled={loadingOlder}
                    style={styles.loadOlder}
                  >
                    {loadingOlder ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Text style={styles.loadOlderText}>Загрузить ещё</Text>
                    )}
                  </Pressable>
                ) : null
              }
              ListEmptyComponent={
                <View style={styles.center}>
                  <Text style={styles.emptyText}>Сообщений пока нет</Text>
                </View>
              }
            />

            {!atBottom ? (
              <Pressable style={styles.scrollDown} onPress={scrollToBottom}>
                <Ionicons
                  name="chevron-down"
                  size={22}
                  color={colors.primary}
                />
                {unread > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {unread > 99 ? '99+' : unread}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ) : null}
          </View>
        )}

        <MessageInput
          onSend={handleSend}
          onTyping={emitTyping}
          contextTitle={
            editing
              ? 'Изменение сообщения'
              : replyTo
                ? `Ответ @${replyTo.authorUsername}`
                : null
          }
          contextText={editing ? editing.text : replyTo?.text ?? null}
          onCancelContext={cancelContext}
          draftKey={editing ? `edit:${editing.id}` : null}
          draftText={editing?.text}
        />
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={pendingDelete !== null}
        title="Удалить сообщение?"
        message="Сообщение будет удалено у всех участников чата."
        confirmLabel="Удалить"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      {isGroupChat && chat ? (
        <GroupInfoModal
          visible={groupOpen}
          room={chat}
          onClose={() => setGroupOpen(false)}
          onChanged={() => {
            void reload();
            void reloadChats(true);
          }}
          onLeft={() => {
            setGroupOpen(false);
            router.replace('/(tabs)');
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgLight },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.bgWhite,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderColor,
    gap: 6,
  },
  back: { padding: 4 },
  name: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  status: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  statusOnline: { color: colors.success, fontWeight: '600' },
  list: { paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorText: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.primaryBg,
  },
  retryText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  emptyText: { fontSize: 14, color: colors.textMuted },
  loadOlder: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 8,
    borderRadius: 14,
    backgroundColor: colors.primaryBg,
    minWidth: 140,
    alignItems: 'center',
  },
  loadOlderText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  scrollDown: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.bgWhite,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderColor,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
