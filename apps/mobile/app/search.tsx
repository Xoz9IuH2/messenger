import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Limits,
  messagePreviewText,
  roomDisplayName,
  type Message,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { errorMessage } from '../lib/error-message';
import { formatPreviewTime, toInitials } from '../lib/format';
import { useChats } from '../lib/chats-context';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

type SearchFilter = 'all' | 'media' | 'files' | 'links';

const FILTERS: Array<[SearchFilter, string]> = [
  ['all', 'Все'],
  ['media', 'Медиа'],
  ['files', 'Файлы'],
  ['links', 'Ссылки'],
];

/** Подсвечивает вхождения запроса в тексте результата. */
function Highlight({
  text,
  query,
  style,
  hitStyle,
}: {
  text: string;
  query: string;
  style: { fontSize: number; color: string };
  hitStyle: { backgroundColor: string; color: string };
}) {
  const q = query.trim();
  if (!q) return <Text style={style}>{text}</Text>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const nodes: ReactNode[] = [];
  let from = 0;
  let index = lower.indexOf(needle);
  let key = 0;
  while (index !== -1) {
    if (index > from) {
      nodes.push(
        <Text key={key++} style={style}>
          {text.slice(from, index)}
        </Text>,
      );
    }
    nodes.push(
      <Text key={key++} style={hitStyle}>
        {text.slice(index, index + needle.length)}
      </Text>,
    );
    from = index + needle.length;
    index = lower.indexOf(needle, from);
  }
  if (from < text.length) {
    nodes.push(
      <Text key={key++} style={style}>
        {text.slice(from)}
      </Text>,
    );
  }
  return <Text style={style}>{nodes}</Text>;
}

/**
 * Поиск по сообщениям во всех чатах пользователя. Полнотекстовый запрос уходит
 * на сервер с задержкой при вводе; фильтры «Медиа/Файлы/Ссылки» работают и без
 * запроса. Результат открывает нужный чат с прокруткой к сообщению.
 */
export default function SearchScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { rooms } = useChats();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [results, setResults] = useState<Message[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async (rawQuery: string, nextFilter: SearchFilter) => {
    const q = rawQuery.trim();
    if (nextFilter === 'all' && q.length < Limits.searchMessagesMin) {
      setResults(null);
      return;
    }
    if (
      nextFilter !== 'all' &&
      q.length > 0 &&
      q.length < Limits.searchMessagesMin
    ) {
      setResults(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = [
        `limit=${Limits.searchMessagesLimit}`,
        `filter=${nextFilter}`,
      ];
      if (q) params.push(`q=${encodeURIComponent(q)}`);
      const found = await apiRequest<Message[]>(
        `/messages/search?${params.join('&')}`,
      );
      setResults(found ?? []);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось выполнить поиск'));
      setResults(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Поиск по мере ввода с небольшой задержкой: сервер получает не каждый символ.
  useEffect(() => {
    const q = query.trim();
    const ready =
      filter === 'all'
        ? q.length >= Limits.searchMessagesMin
        : q.length === 0 || q.length >= Limits.searchMessagesMin;
    if (!ready) {
      setResults(null);
      setError(null);
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(query, filter);
    }, 350);
    return () => clearTimeout(timer);
  }, [query, filter, runSearch]);

  const label = (roomId: string): string => {
    const room = rooms.find((r) => r.id === roomId);
    return room ? roomDisplayName(room) : 'Чат';
  };

  const open = (message: Message) => {
    router.push(`/chat/${message.roomId}?messageId=${message.id}`);
  };

  const q = query.trim();
  let hint: string;
  if (filter === 'all' && q.length < Limits.searchMessagesMin) {
    hint = `Введите минимум ${Limits.searchMessagesMin} символа`;
  } else if (
    filter !== 'all' &&
    q.length > 0 &&
    q.length < Limits.searchMessagesMin
  ) {
    hint = `Введите минимум ${Limits.searchMessagesMin} символа или очистите строку`;
  } else {
    hint = 'Начните вводить запрос — поиск по всем чатам';
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(tabs)');
          }}
          hitSlop={10}
          style={styles.back}
          accessibilityLabel="Назад"
        >
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск по сообщениям..."
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => void runSearch(query, filter)}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              accessibilityLabel="Очистить"
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.filters}>
        {FILTERS.map(([key, text]) => (
          <Pressable
            key={key}
            onPress={() => setFilter(key)}
            style={[styles.chip, filter === key && styles.chipActive]}
          >
            <Text
              style={[styles.chipText, filter === key && styles.chipTextActive]}
            >
              {text}
            </Text>
          </Pressable>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : results === null ? (
        <View style={styles.center}>
          <Ionicons name="search" size={40} color={colors.textMuted} />
          <Text style={styles.hint}>{hint}</Text>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.hint}>Ничего не найдено</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          renderItem={({ item }) => {
            const roomLabel = label(item.roomId);
            return (
              <Pressable style={styles.row} onPress={() => open(item)}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {toInitials(roomLabel)}
                  </Text>
                </View>
                <View style={styles.rowBody}>
                  <View style={styles.rowHead}>
                    <Text style={styles.roomName} numberOfLines={1}>
                      {roomLabel}
                    </Text>
                    <Text style={styles.time}>
                      {formatPreviewTime(item.createdAt)}
                    </Text>
                  </View>
                  <Text style={styles.preview} numberOfLines={2}>
                    <Text style={styles.author}>@{item.authorUsername}: </Text>
                    <Highlight
                      text={messagePreviewText(item)}
                      query={query}
                      style={styles.previewText}
                      hitStyle={styles.hit}
                    />
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bgWhite },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderColor,
    },
    back: { padding: 4 },
    searchBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.primaryBg,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    input: { flex: 1, fontSize: 15, color: colors.textPrimary, padding: 0 },
    filters: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: colors.primaryBg,
    },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },
    chipTextActive: { color: '#fff' },
    error: {
      fontSize: 13,
      color: colors.danger,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 12,
    },
    hint: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
    },
    list: { paddingHorizontal: 16, paddingBottom: 24 },
    divider: { height: 1, backgroundColor: colors.borderColor, opacity: 0.6 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
    },
    avatar: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: '#fff', fontWeight: '700', fontSize: 15 },
    rowBody: { flex: 1, gap: 3 },
    rowHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    roomName: {
      flex: 1,
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    time: { fontSize: 12, color: colors.textMuted },
    preview: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
    previewText: { fontSize: 13, color: colors.textSecondary },
    author: { fontWeight: '600', color: colors.primary },
    hit: { backgroundColor: colors.primaryBg, color: colors.primary },
  });
