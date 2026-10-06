import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useFocusEffect, router } from 'expo-router';
import { SearchBar } from '../../components/SearchBar';
import { FilterChips } from '../../components/FilterChips';
import { ChatListItem } from '../../components/ChatListItem';
import { NewDirectChatModal } from '../../components/NewDirectChatModal';
import { useChats } from '../../lib/chats-context';
import { colors, shadows } from '../../theme/colors';
import type { Room } from '@messenger/shared';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function ChatsScreen() {
  const [filter, setFilter] = useState('Все');
  const [query, setQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const { chats, loading, error, reload } = useChats();

  // При возврате на вкладку — тихо обновляем список
  useFocusEffect(
    useCallback(() => {
      reload(true);
    }, [reload]),
  );

  const filtered = useMemo(() => {
    let list = chats;
    if (filter === 'Группы') list = list.filter((c) => c.isGroup);
    if (filter === 'Личные') list = list.filter((c) => !c.isGroup);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.preview.toLowerCase().includes(q),
      );
    }
    return list;
  }, [chats, filter, query]);

  const fabScale = useSharedValue(1);
  const fabStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.value }],
  }));

  const handleRoomCreated = (room: Room) => {
    setModalVisible(false);
    router.push(`/chat/${room.id}`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Aurora</Text>
          <Text style={styles.subtitle}>
            {loading
              ? 'загрузка…'
              : error
              ? error
              : `${chats.length} чатов`}
          </Text>
        </View>
        <Pressable hitSlop={10} onPress={() => router.push('/settings')}>
          <Ionicons
            name="settings-outline"
            size={24}
            color={colors.textPrimary}
          />
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <SearchBar value={query} onChangeText={setQuery} />
      </View>

      <View style={styles.filtersWrap}>
        <FilterChips active={filter} onChange={setFilter} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons
            name="cloud-offline-outline"
            size={44}
            color={colors.textMuted}
          />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <ChatListItem
              initials={item.initials}
              name={item.name}
              preview={item.preview}
              time={item.time}
              onPress={() => router.push(`/chat/${item.id}`)}
            />
          )}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>Пока нет чатов</Text>
            </View>
          }
        />
      )}

      <AnimatedPressable
        onPressIn={() => (fabScale.value = withSpring(0.9))}
        onPressOut={() => (fabScale.value = withSpring(1))}
        onPress={() => setModalVisible(true)}
        style={[styles.fab, fabStyle, shadows.primary]}
      >
        <Ionicons name="create-outline" size={24} color="#fff" />
      </AnimatedPressable>

      <NewDirectChatModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onCreated={handleRoomCreated}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  searchWrap: { paddingHorizontal: 20, paddingBottom: 12 },
  filtersWrap: { paddingHorizontal: 20, paddingBottom: 8 },
  list: { paddingHorizontal: 20, paddingBottom: 120 },
  divider: { height: 1, backgroundColor: colors.borderColor, opacity: 0.6 },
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
  emptyText: { fontSize: 14, color: colors.textMuted },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});