import { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import { Avatar } from '../../components/Avatar';
import { MessageBubble } from '../../components/MessageBubble';
import { MessageInput } from '../../components/MessageInput';
import { useChatMessages, ChatMessage } from '../../hooks/useChats';
import { colors } from '../../theme/colors';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { messages, chat, loading, error, sendMessage } = useChatMessages(
    String(id),
  );
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const handleSend = (text: string) => {
    sendMessage(text);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  };

  const roomTitle = chat
    ? chat.type === 'private'
      ? chat.peer?.username ?? 'Личка'
      : chat.name ?? 'Чат'
    : 'Чат';

  const initials = roomTitle
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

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

          <Avatar initials={initials || '?'} size={40} />

          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.name} numberOfLines={1}>
              {roomTitle}
            </Text>
            <Text style={styles.status}>
              {chat?.type === 'private' ? 'личный чат' : 'общий чат'}
            </Text>
          </View>

          <Pressable hitSlop={10} style={styles.callBtn}>
            <Ionicons name="call-outline" size={22} color={colors.primary} />
          </Pressable>
        </View>

        {error ? (
          <View style={styles.center}>
            <Ionicons
              name="lock-closed-outline"
              size={44}
              color={colors.textMuted}
            />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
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
              />
            )}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={styles.emptyText}>Сообщений пока нет</Text>
              </View>
            }
          />
        )}

        <MessageInput onSend={handleSend} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  callBtn: { padding: 8 },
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
  emptyText: { fontSize: 14, color: colors.textMuted },
});