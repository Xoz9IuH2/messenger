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
  ImageBackground,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import {
  Limits,
  ReactionEmoji,
  messagePreviewText,
  type Attachment,
  type Message,
} from '@messenger/shared';
import { Avatar } from '../../components/Avatar';
import { MessageBubble } from '../../components/MessageBubble';
import { MessageInput } from '../../components/MessageInput';
import { AttachmentSheet } from '../../components/AttachmentSheet';
import { StickerPickerModal } from '../../components/StickerPickerModal';
import { ConfirmModal } from '../../components/ConfirmModal';
import { GroupInfoModal } from '../../components/GroupInfoModal';
import { RoomInfoModal } from '../../components/RoomInfoModal';
import { ForwardModal } from '../../components/ForwardModal';
import { useChatMessages, ChatMessage } from '../../hooks/useChats';
import { useChats } from '../../lib/chats-context';
import { usePresence } from '../../lib/presence-context';
import { errorMessage } from '../../lib/error-message';
import { toInitials } from '../../lib/format';
import { guessMime, uploadAttachment } from '../../lib/upload';
import type { ThemeColors } from '../../theme/colors';
import { useStyles, useTheme, useThemeColors } from '../../theme/theme';
import LIGHT_BG from '../../assets/backgrounds/light.png';
import DARK_BG from '../../assets/backgrounds/dark.png';

/** Насколько близко к низу считаем, что мы «внизу». */
const BOTTOM_THRESHOLD = 40;
/** Порог у верха, после которого догружаем историю. */
const TOP_THRESHOLD = 40;

export default function ChatScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { scheme } = useTheme();
  const { id, messageId } = useLocalSearchParams<{
    id: string;
    messageId?: string;
  }>();
  const { isOnline } = usePresence();
  const {
    messages,
    myId,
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
  const { markRead, reload: reloadChats } = useChats();

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const atBottomRef = useRef(true);
  const voiceLimitAlertedRef = useRef(false);
  const recorderRef = useRef<ReturnType<typeof useAudioRecorder> | null>(null);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY });
  const recorderState = useAudioRecorderState(recorder, 250);
  recorderRef.current = recorder;

  const [atBottom, setAtBottom] = useState(true);
  const [unread, setUnread] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<ChatMessage | null>(null);
  const [deleteScope, setDeleteScope] = useState<'all' | 'me'>('all');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [forwardIds, setForwardIds] = useState<string[]>([]);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Сообщение, к которому нужно прокрутить (переход из глобального поиска). */
  const [pendingJump, setPendingJump] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [searchFilter, setSearchFilter] = useState<
    'all' | 'media' | 'files' | 'links'
  >('all');

  // Вложения и стикеры, ожидающие отправки.
  const [pendingAttachment, setPendingAttachment] = useState<Attachment | null>(null);
  const [pendingStickerId, setPendingStickerId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);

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

  // При смене чата не переносим в новый чат черновик вложения/запись.
  useEffect(() => {
    setPendingAttachment(null);
    setPendingStickerId(null);
    setUploadError(null);
    setReplyTo(null);
    setEditing(null);
    setAttachOpen(false);
    setStickersOpen(false);
    setSelectionMode(false);
    setSelectedIds(new Set());
    setForwardIds([]);
    setRoomInfoOpen(false);
    if (recorderRef.current?.isRecording) void recorderRef.current.stop();
  }, [id]);

  // Открытие из глобального поиска: запоминаем целевое сообщение, к которому
  // прокрутим после загрузки ленты (см. эффект ниже).
  useEffect(() => {
    setPendingJump(
      typeof messageId === 'string' && messageId ? messageId : null,
    );
  }, [messageId, id]);

  useEffect(
    () => () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    },
    [],
  );

  // Запись не должна «висеть» после ухода из чата.
  useEffect(
    () => () => {
      if (recorderRef.current?.isRecording) void recorderRef.current.stop();
    },
    [],
  );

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
    setPendingAttachment(null);
    setPendingStickerId(null);
    setStickersOpen(false);
  }, []);

  /** Загружает файл через /attachments, показывая состояние и ошибку. */
  const doUpload = useCallback(
    async (
      file: { uri: string; name: string; mime?: string | null; size?: number | null },
      options?: { kind?: 'voice'; durationMs?: number },
    ): Promise<Attachment | null> => {
      setUploading(true);
      setUploadPercent(0);
      setUploadError(null);
      try {
        return await uploadAttachment(file, {
          ...options,
          onProgress: setUploadPercent,
        });
      } catch (e: unknown) {
        const message = errorMessage(e, 'Не удалось загрузить файл');
        setUploadError(message);
        Alert.alert('Ошибка загрузки', message);
        return null;
      } finally {
        setUploading(false);
        setUploadPercent(0);
      }
    },
    [],
  );

  /** Выбрать фото или видео из галереи. */
  const pickMedia = useCallback(async () => {
    setAttachOpen(false);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к галерее, чтобы отправлять фото и видео.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 1,
        allowsEditing: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;

      const isVideo = asset.type === 'video';
      const name =
        asset.fileName ??
        `${isVideo ? 'video' : 'photo'}-${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`;
      const uploaded = await doUpload(
        {
          uri: asset.uri,
          name,
          mime: asset.mimeType ?? guessMime(name),
          size: asset.fileSize ?? null,
        },
        { durationMs: asset.duration ?? undefined },
      );
      if (uploaded) {
        setPendingAttachment(uploaded);
        setPendingStickerId(null);
      }
    } catch (e: unknown) {
      Alert.alert('Ошибка', errorMessage(e, 'Не удалось выбрать медиа'));
    }
  }, [doUpload]);

  /** Выбрать любой файл: музыку, документ, архив и так далее. */
  const pickFile = useCallback(async () => {
    setAttachOpen(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;

      const uploaded = await doUpload({
        uri: asset.uri,
        name: asset.name,
        mime: asset.mimeType ?? guessMime(asset.name),
        size: asset.size ?? null,
      });
      if (uploaded) {
        setPendingAttachment(uploaded);
        setPendingStickerId(null);
      }
    } catch (e: unknown) {
      Alert.alert('Ошибка', errorMessage(e, 'Не удалось выбрать файл'));
    }
  }, [doUpload]);

  const startRecording = useCallback(async () => {
    if (uploading || editing || recorder.isRecording) return;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Нет доступа', 'Разрешите Aurora использовать микрофон.');
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync({ ...RecordingPresets.HIGH_QUALITY });
      voiceLimitAlertedRef.current = false;
      recorder.record();
    } catch (e: unknown) {
      Alert.alert('Ошибка записи', errorMessage(e, 'Не удалось начать запись'));
    }
  }, [editing, recorder, uploading]);

  /** Остановить запись и либо отправить голосовое, либо выбросить его. */
  const finishRecording = useCallback(
    async (send: boolean) => {
      if (!recorder.isRecording) return;
      try {
        await recorder.stop();
      } catch (e: unknown) {
        Alert.alert('Ошибка записи', errorMessage(e, 'Не удалось остановить запись'));
        return;
      }
      if (!send) return;

      const uri = recorder.uri;
      const status = recorder.getStatus();
      const rawDuration = Math.max(
        1,
        Math.round(status?.durationMillis ?? recorderState.durationMillis ?? 0),
      );
      const durationMs = Math.min(rawDuration, Limits.voiceMaxDurationMs);
      if (!uri || durationMs < 1) {
        Alert.alert('Голосовое сообщение', 'Запись слишком короткая');
        return;
      }

      const uploaded = await doUpload(
        {
          uri,
          name: `voice-${Date.now()}.${Platform.OS === 'web' ? 'webm' : 'm4a'}`,
          mime: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4',
          size: null,
        },
        { kind: 'voice', durationMs },
      );
      if (uploaded) {
        sendMessage('', replyTo, uploaded, null);
        setReplyTo(null);
        requestAnimationFrame(() => scrollToBottom());
      }
    },
    [doUpload, recorder, recorderState.durationMillis, replyTo, scrollToBottom, sendMessage],
  );

  // Достигли лимита — завершаем запись и отправляем её, как это делает веб.
  // Иначе последняя минута записи просто терялась бы.
  useEffect(() => {
    if (
      recorderState.isRecording &&
      recorderState.durationMillis >= Limits.voiceMaxDurationMs &&
      !voiceLimitAlertedRef.current
    ) {
      voiceLimitAlertedRef.current = true;
      void finishRecording(true);
      Alert.alert(
        'Голосовое сообщение',
        `Можно записать не больше ${Math.round(Limits.voiceMaxDurationMs / 60_000)} мин.`,
      );
    }
  }, [finishRecording, recorderState.durationMillis, recorderState.isRecording]);

  const handleSend = (text: string) => {
    if (editing) {
      if (pendingAttachment || pendingStickerId) {
        Alert.alert('Изменение сообщения', 'Сначала уберите вложение или стикер');
        return;
      }
      void editMessage(editing.id, text);
      setEditing(null);
    } else {
      sendMessage(text, replyTo, pendingAttachment, pendingStickerId);
      setReplyTo(null);
      setPendingAttachment(null);
      setPendingStickerId(null);
    }
    requestAnimationFrame(() => scrollToBottom());
  };

  /** Полный выбор реакций из реестра `ReactionEmoji`. */
  const openReactionPicker = useCallback(
    (m: ChatMessage) => {
      if (m.pending || m.failed) return;
      Alert.alert('Реакция', undefined, [
        ...ReactionEmoji.map((emoji) => ({
          text: emoji,
          onPress: () => {
            void toggleReaction(m.id, emoji);
          },
        })),
        { text: 'Отмена', style: 'cancel' as const },
      ]);
    },
    [toggleReaction],
  );

  /** Прокрутка к сообщению в текущей ленте + временная подсветка. */
  const flashMessage = useCallback((messageId: string) => {
    setHighlightId(messageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightId(null), 2800);
  }, []);

  const jumpToMessage = useCallback(
    (messageId: string) => {
      const idx = messages.findIndex((x) => x.id === messageId);
      if (idx < 0) {
        Alert.alert(
          'Переход к сообщению',
          'Сообщение ещё не загружено в ленту. Прокрутите вверх, чтобы подгрузить историю.',
        );
        return;
      }
      requestAnimationFrame(() => {
        try {
          listRef.current?.scrollToIndex({
            index: idx,
            animated: true,
            viewPosition: 0.3,
          });
        } catch {
          // Высоты ещё не измерены — onScrollToIndexFailed повторит попытку.
        }
      });
      flashMessage(messageId);
    },
    [flashMessage, messages],
  );

  // Переход к сообщению из глобального поиска: показываем его, подгружая
  // историю, пока оно не окажется в ленте, и подсвечиваем на пару секунд.
  useEffect(() => {
    if (!pendingJump || loading) return;
    const target = pendingJump;
    const idx = messages.findIndex((m) => m.id === target);
    if (idx < 0) {
      if (hasMore) {
        if (!loadingOlder) void loadOlder();
      } else {
        setPendingJump(null);
      }
      return;
    }
    setPendingJump(null);
    requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToIndex({
          index: idx,
          animated: true,
          viewPosition: 0.3,
        });
      } catch {
        // Высоты ещё не измерены — onScrollToIndexFailed повторит попытку.
      }
    });
    flashMessage(target);
  }, [
    pendingJump,
    messages,
    loading,
    hasMore,
    loadingOlder,
    loadOlder,
    flashMessage,
  ]);

  /** Долгий тап по сообщению: ответить, реакция, переслать, копировать, изменить/удалить. */
  const requestDelete = useCallback(
    (m: ChatMessage, scope: 'all' | 'me') => {
      setDeleteScope(scope);
      setPendingDelete(m);
    },
    [],
  );

  const openActions = useCallback(
    (m: ChatMessage) => {
      if (m.pending || m.failed) return;
      if (selectionMode) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(m.id)) next.delete(m.id);
          else next.add(m.id);
          return next;
        });
        return;
      }
      type Btn = {
        text: string;
        onPress?: () => void;
        style?: 'default' | 'cancel' | 'destructive';
      };
      const buttons: Btn[] = [
        { text: 'Ответить', onPress: () => startReply(m) },
        { text: 'Реакция…', onPress: () => openReactionPicker(m) },
      ];
      if (m.text.trim()) {
        buttons.push({
          text: 'Копировать текст',
          onPress: () => {
            void Clipboard.setStringAsync(m.text);
          },
        });
      }
      buttons.push({
        text: 'Переслать…',
        onPress: () => setForwardIds([m.id]),
      });
      buttons.push({
        text: 'Выбрать несколько',
        onPress: () => {
          setSelectionMode(true);
          setSelectedIds(new Set([m.id]));
        },
      });
      if (m.outgoing) {
        buttons.push({ text: 'Изменить', onPress: () => startEdit(m) });
        buttons.push({
          text: 'Удалить у всех',
          style: 'destructive',
          onPress: () => requestDelete(m, 'all'),
        });
      }
      buttons.push({
        text: 'Удалить у себя',
        style: 'destructive',
        onPress: () => requestDelete(m, 'me'),
      });
      buttons.push({ text: 'Отмена', style: 'cancel' });
      Alert.alert('Сообщение', undefined, buttons);
    },
    [openReactionPicker, requestDelete, selectionMode, startEdit, startReply],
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
      await deleteMessage(pendingDelete.id, deleteScope);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }, [deleteMessage, deleteScope, pendingDelete]);

  const toggleSelect = useCallback((m: ChatMessage) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(m.id)) next.delete(m.id);
      else next.add(m.id);
      return next;
    });
  }, []);

  const exitSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const copySelected = useCallback(async () => {
    const text = messages
      .filter((m) => selectedIds.has(m.id))
      .map((m) => m.text)
      .filter(Boolean)
      .join('\n\n');
    if (text) await Clipboard.setStringAsync(text);
  }, [messages, selectedIds]);

  const deleteSelectedForMe = useCallback(async () => {
    const ids = [...selectedIds];
    for (const mid of ids) {
      await deleteMessage(mid, 'me');
    }
    exitSelection();
  }, [deleteMessage, exitSelection, selectedIds]);

  const forwardSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const order = new Map(messages.map((m, i) => [m.id, i]));
    setForwardIds(
      [...selectedIds].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)),
    );
  }, [messages, selectedIds]);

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

  const runSearch = useCallback(
    async (nextFilter?: 'all' | 'media' | 'files' | 'links') => {
      const f = nextFilter ?? searchFilter;
      const q = searchQuery.trim();
      if (f === 'all' && q.length < 2) {
        setSearchResults([]);
        return;
      }
      if (f !== 'all' && q.length > 0 && q.length < 2) {
        setSearchResults([]);
        return;
      }
      try {
        const params = [`limit=20`, `filter=${f}`];
        if (q) params.push(`q=${encodeURIComponent(q)}`);
        const res = await apiRequest<Message[]>(
          `/messages/search?${params.join('&')}`,
        );
        // показываем только сообщения этого чата
        setSearchResults((res ?? []).filter((m) => m.roomId === String(id)));
      } catch {
        setSearchResults([]);
      }
    },
    [id, searchQuery, searchFilter],
  );

  const filteredResults = searchResults;

  const backgroundSource = scheme === 'dark' ? DARK_BG : LIGHT_BG;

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

          <Avatar
            initials={initials || '?'}
            size={40}
            online={peerOnline}
            avatarUrl={chat?.peer?.avatarUrl ?? null}
          />

          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.name} numberOfLines={1}>
              {chat?.pinned ? '📌 ' : ''}
              {roomTitle}
            </Text>
            <Text style={[styles.status, peerOnline && styles.statusOnline]}>
              {typingUsers.length > 0
                ? typingUsers.length === 1
                  ? `${typingUsers[0]} печатает…`
                  : 'Печатают…'
                : isPrivateChat
                  ? peerOnline
                    ? 'в сети'
                    : 'не в сети'
                  : isGroupChat
                    ? 'групповой чат'
                    : 'общий чат'}
              {chat?.muted ? ' · уведомления выкл.' : ''}
            </Text>
          </View>

          {selectionMode ? (
            <Pressable
              onPress={exitSelection}
              hitSlop={10}
              style={styles.back}
              accessibilityLabel="Отменить выбор"
            >
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </Pressable>
          ) : (
            <>
              <Pressable
                onPress={() => setSelectionMode(true)}
                hitSlop={10}
                style={styles.back}
                accessibilityLabel="Выбрать сообщения"
              >
                <Ionicons
                  name="checkmark-circle-outline"
                  size={22}
                  color={colors.textPrimary}
                />
              </Pressable>
              <Pressable
                onPress={() => setRoomInfoOpen(true)}
                hitSlop={10}
                style={styles.back}
                accessibilityLabel="Информация о чате"
              >
                <Ionicons
                  name="information-circle-outline"
                  size={23}
                  color={colors.textPrimary}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  setSearchOpen((v) => !v);
                  setSearchResults([]);
                  setSearchQuery('');
                }}
                hitSlop={10}
                style={styles.back}
                accessibilityLabel="Поиск"
              >
                <Ionicons
                  name="search-outline"
                  size={22}
                  color={colors.textPrimary}
                />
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
            </>
          )}
        </View>

        {searchOpen ? (
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              gap: 8,
              borderBottomWidth: 1,
              borderBottomColor: colors.borderColor,
              backgroundColor: colors.bgWhite,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Поиск по сообщениям..."
                placeholderTextColor={colors.textMuted}
                style={{
                  flex: 1,
                  backgroundColor: colors.primaryBg,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  color: colors.textPrimary,
                }}
                onSubmitEditing={() => void runSearch()}
                returnKeyType="search"
              />
              <Pressable onPress={() => void runSearch()} style={{ padding: 8 }}>
                <Ionicons name="arrow-forward" size={20} color={colors.primary} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(
                [
                  ['all', 'Все'],
                  ['media', 'Медиа'],
                  ['files', 'Файлы'],
                  ['links', 'Ссылки'],
                ] as const
              ).map(([key, label]) => (
                <Pressable
                  key={key}
                  onPress={() => {
                    setSearchFilter(key);
                    void runSearch(key);
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 12,
                    backgroundColor:
                      searchFilter === key ? colors.primary : colors.primaryBg,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '600',
                      color: searchFilter === key ? '#fff' : colors.primary,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {filteredResults.length > 0 ? (
              <View style={{ maxHeight: 160 }}>
                {filteredResults.slice(0, 8).map((m) => {
                  const idx = messages.findIndex((x) => x.id === m.id);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        setSearchResults([]);
                        if (idx >= 0) {
                          requestAnimationFrame(() => {
                            try {
                              listRef.current?.scrollToIndex({
                                index: idx,
                                animated: true,
                                viewPosition: 0.3,
                              });
                            } catch {
                              listRef.current?.scrollToEnd({ animated: true });
                            }
                          });
                          flashMessage(m.id);
                        } else {
                          Alert.alert(
                            'Поиск',
                            'Сообщение найдено, но ещё не загружено в текущую ленту. Прокрутите вверх для подгрузки истории.',
                          );
                        }
                      }}
                      style={{ paddingVertical: 6 }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{ fontSize: 12, color: colors.textMuted }}
                      >
                        @{m.authorUsername}:{' '}
                        {m.text?.trim() ||
                          m.attachment?.name ||
                          (m.stickerId ? 'Стикер' : 'Сообщение')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : searchQuery.trim().length >= 2 || searchFilter !== 'all' ? (
              <Text style={{ fontSize: 12, color: colors.textMuted }}>
                {searchFilter === 'all'
                  ? 'Нажмите поиск для результатов'
                  : 'Ничего не найдено'}
              </Text>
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
            <ImageBackground
              source={backgroundSource}
              resizeMode="cover"
              style={styles.flex}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  scheme === 'dark' ? styles.darkOverlay : styles.lightOverlay,
                ]}
              />
              <FlatList
                ref={listRef}
                data={messages}
                keyExtractor={(m) => m.id}
                style={styles.flex}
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
                    attachment={item.attachment ?? null}
                    stickerId={item.stickerId ?? null}
                    reactions={(item.reactions ?? []).map((r) => ({
                      emoji: r.emoji,
                      count: r.userIds.length,
                      mine: r.userIds.includes(myId),
                    }))}
                    forwardedFrom={item.forwardedFrom?.authorUsername ?? null}
                    onRetry={() => retryMessage(item.id)}
                    onLongPress={() => openActions(item)}
                    onToggleReaction={(emoji) => void toggleReaction(item.id, emoji)}
                    onJumpToReply={jumpToMessage}
                    selectionMode={selectionMode}
                    selected={selectedIds.has(item.id)}
                    onToggleSelect={() => toggleSelect(item)}
                    highlighted={highlightId === item.id}
                  />
                )}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={16}
                onScroll={handleScroll}
                maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
                onScrollToIndexFailed={(info) => {
                  // Высоты сообщений разные, поэтому точный индекс может быть
                  // ещё не измерен. Прыгаем по оценке смещения, затем, когда
                  // нужная область отрисована, повторяем точную прокрутку.
                  listRef.current?.scrollToOffset({
                    offset: Math.max(0, info.averageItemLength * info.index),
                    animated: false,
                  });
                  setTimeout(() => {
                    try {
                      listRef.current?.scrollToIndex({
                        index: info.index,
                        animated: true,
                        viewPosition: 0.3,
                      });
                    } catch {
                      listRef.current?.scrollToEnd({ animated: true });
                    }
                  }, 120);
                }}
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
            </ImageBackground>
          </View>
        )}

        {selectionMode ? (
          <View style={styles.selectionBar}>
            <Text style={styles.selectionCount}>
              Выбрано: {selectedIds.size}
            </Text>
            <View style={styles.selectionActions}>
              <Pressable
                onPress={() => void copySelected()}
                disabled={selectedIds.size === 0}
                style={[
                  styles.selectionBtn,
                  selectedIds.size === 0 && { opacity: 0.45 },
                ]}
                accessibilityLabel="Копировать"
              >
                <Ionicons name="copy-outline" size={18} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={forwardSelected}
                disabled={selectedIds.size === 0}
                style={[
                  styles.selectionBtn,
                  selectedIds.size === 0 && { opacity: 0.45 },
                ]}
                accessibilityLabel="Переслать"
              >
                <Ionicons name="share-outline" size={18} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => void deleteSelectedForMe()}
                disabled={selectedIds.size === 0}
                style={[
                  styles.selectionBtn,
                  selectedIds.size === 0 && { opacity: 0.45 },
                ]}
                accessibilityLabel="Удалить у себя"
              >
                <Ionicons name="eye-off-outline" size={18} color={colors.danger} />
              </Pressable>
              <Pressable onPress={exitSelection} style={styles.selectionBtn}>
                <Text style={styles.selectionCancel}>Отмена</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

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
          contextText={
            editing
              ? editing.text
              : replyTo
                ? messagePreviewText(replyTo)
                : null
          }
          onCancelContext={cancelContext}
          draftKey={editing ? `edit:${editing.id}` : null}
          draftText={editing?.text}
          isEditing={editing !== null}
          onAttachPress={() => setAttachOpen(true)}
          onStickerPress={() => setStickersOpen(true)}
          pendingAttachment={pendingAttachment}
          onRemoveAttachment={() => setPendingAttachment(null)}
          pendingStickerId={pendingStickerId}
          onRemoveSticker={() => setPendingStickerId(null)}
          uploading={uploading}
          uploadProgress={uploadPercent}
          uploadError={uploadError}
          stickersOpen={stickersOpen}
          recording={recorderState.isRecording}
          recordingMs={recorderState.durationMillis}
          onStartRecording={() => void startRecording()}
          onCancelRecording={() => void finishRecording(false)}
          onSendRecording={() => void finishRecording(true)}
        />
      </KeyboardAvoidingView>

      <ConfirmModal
        visible={pendingDelete !== null}
        title={
          deleteScope === 'me'
            ? 'Удалить сообщение у себя?'
            : 'Удалить сообщение?'
        }
        message={
          deleteScope === 'me'
            ? 'Сообщение исчезнет только у вас. Остальные участники его по-прежнему увидят.'
            : 'Сообщение будет удалено у всех участников чата.'
        }
        confirmLabel="Удалить"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      <ForwardModal
        visible={forwardIds.length > 0}
        messageIds={forwardIds}
        currentRoomId={String(id)}
        onClose={() => {
          setForwardIds([]);
          exitSelection();
        }}
        onForward={(messageId, toRoomId, caption) =>
          forwardMessage(messageId, toRoomId, caption)
        }
      />

      {chat ? (
        <RoomInfoModal
          visible={roomInfoOpen}
          room={chat}
          onClose={() => setRoomInfoOpen(false)}
          onChanged={() => {
            void reload();
            void reloadChats(true);
          }}
          onJumpToMessage={(messageId) => {
            setRoomInfoOpen(false);
            jumpToMessage(messageId);
          }}
        />
      ) : null}

      <AttachmentSheet
        visible={attachOpen}
        onClose={() => setAttachOpen(false)}
        onPickMedia={() => void pickMedia()}
        onPickFile={() => void pickFile()}
      />

      <StickerPickerModal
        visible={stickersOpen}
        onClose={() => setStickersOpen(false)}
        onPick={(sticker) => {
          setPendingStickerId(sticker.id);
          setPendingAttachment(null);
          setStickersOpen(false);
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

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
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
    selectionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: colors.primaryBg,
      borderTopWidth: 1,
      borderTopColor: colors.borderColor,
      gap: 8,
    },
    selectionCount: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primary,
    },
    selectionActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    selectionBtn: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: colors.bgWhite,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectionCancel: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
    list: { paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
    lightOverlay: { backgroundColor: 'rgba(255,255,255,0.62)' },
    darkOverlay: { backgroundColor: 'rgba(8,8,20,0.52)' },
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
