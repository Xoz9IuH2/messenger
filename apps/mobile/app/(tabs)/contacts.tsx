import { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SearchBar } from '../../components/SearchBar';
import { Avatar } from '../../components/Avatar';
import { useContacts, Contact } from '../../hooks/useContacts';
import { colors } from '../../theme/colors';

export default function ContactsScreen() {
  const [query, setQuery] = useState('');
  const { sections, onlineCount } = useContacts();

  const filteredSections = useMemo(() => {
    if (!query.trim()) return sections;
    const q = query.toLowerCase();
    return sections
      .map((s) => ({
        ...s,
        data: s.data.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.username.toLowerCase().includes(q),
        ),
      }))
      .filter((s) => s.data.length > 0);
  }, [sections, query]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Контакты</Text>
          <Text style={styles.subtitle}>{onlineCount} в сети</Text>
        </View>
        <Pressable hitSlop={10}>
          <Ionicons
            name="qr-code-outline"
            size={24}
            color={colors.textPrimary}
          />
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <SearchBar
          placeholder="Поиск по имени или @username"
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <SectionList
        sections={filteredSections}
        keyExtractor={(i) => i.id}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({ item, index }) => (
          <ContactRow contact={item} index={index} />
        )}
        ListHeaderComponent={
          <Pressable style={styles.addRow}>
            <View style={styles.addIcon}>
              <Ionicons
                name="person-add-outline"
                size={22}
                color={colors.primary}
              />
            </View>
            <View style={styles.addTextWrap}>
              <Text style={styles.addTitle}>Добавить контакт</Text>
              <Text style={styles.addSubtitle}>
                По имени пользователя или QR
              </Text>
            </View>
          </Pressable>
        }
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

function ContactRow({ contact, index }: { contact: Contact; index: number }) {
  return (
    <Animated.View entering={FadeIn.delay(index * 30).duration(200)}>
      <Pressable style={styles.row}>
        <Avatar
          initials={contact.initials}
          online={contact.online}
          color={contact.avatarColor}
          delay={index * 30}
        />
        <View style={styles.rowBody}>
          <Text style={styles.rowName}>{contact.name}</Text>
          <Text
            style={[
              styles.rowStatus,
              contact.online && { color: colors.success },
            ]}
          >
            {contact.online
              ? `в сети · ${contact.username}`
              : `${contact.lastSeen} · ${contact.username}`}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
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
  searchWrap: { paddingHorizontal: 20, paddingBottom: 8 },
  list: { paddingHorizontal: 20, paddingBottom: 40 },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 18,
    marginBottom: 6,
  },

  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  addIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTextWrap: { flex: 1 },
  addTitle: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  addSubtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  rowBody: { flex: 1, gap: 2 },
  rowName: { fontSize: 16, fontWeight: '600', color: colors.textPrimary },
  rowStatus: { fontSize: 13, color: colors.textMuted },
});