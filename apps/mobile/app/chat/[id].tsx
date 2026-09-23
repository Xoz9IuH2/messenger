import { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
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
  const { messages, chat, sendMessage } = useChatMessages(String(id));
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const handleSend = (text: string) => {
    sendMessage(text);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
<Pressable
  onPress={() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }}
  hitSlop={10}
  style={styles.back}
>
  <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
</Pressable>

        <Avatar
          initials={chat?.initials ?? '?'}
          online={chat?.online}
          size={40}
        />

        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.name} numberOfLines={1}>
            {chat?.name ?? 'Чат'}
          </Text>
          <Text
            style={[
              styles.status,
              chat?.online && { color: colors.success },
            ]}
          >
            {chat?.online ? 'в сети' : 'был(а) недавно'}
          </Text>
        </View>

        <Pressable hitSlop={10} style={styles.callBtn}>
          <Ionicons name="call-outline" size={22} color={colors.primary} />
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => (
          <MessageBubble
            text={item.text}
            time={item.time}
            outgoing={item.outgoing}
          />
        )}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.dateDivider}>
            <Text style={styles.dateText}>Сегодня</Text>
          </View>
        }
      />

      <MessageInput onSend={handleSend} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgLight },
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
  dateDivider: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: colors.bgWhite,
    borderRadius: 12,
    marginBottom: 8,
  },
  dateText: { fontSize: 11, color: colors.textMuted },
});