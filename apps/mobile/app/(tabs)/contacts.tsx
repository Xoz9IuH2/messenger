import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { UserPreview } from '@messenger/shared';
import { PrimaryButton } from '../../components/PrimaryButton';
import { useChats } from '../../lib/chats-context';
import { createDirectRoom } from '../../hooks/useUsers';
import {
  useContactImport,
  type InvitableContact,
} from '../../hooks/useContactImport';
import { toInitials } from '../../lib/format';
import { INVITE_URL } from '../../lib/config';
import type { ThemeColors } from '../../theme/colors';
import { useStyles, useThemeColors } from '../../theme/theme';

function inviteMessage(): string {
  const base = `Привет! Я в Aurora — давай общаться. Присоединяйся ко мне!`;
  return INVITE_URL ? `${base}\n${INVITE_URL}` : base;
}

export default function ContactsScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { setActiveRoom, reload } = useChats();
  const {
    permission,
    importing,
    progress,
    registered,
    invitable,
    stats,
    error,
    needsPhone,
    requestAccess,
    startImport,
    setMyPhone,
  } = useContactImport();

  const [phone, setPhone] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const savePhone = useCallback(async () => {
    await setMyPhone(phone);
    setPhone('');
    // Свой номер сохранён — сразу повторяем поиск.
    await startImport();
  }, [phone, setMyPhone, startImport]);

  const openChat = useCallback(
    async (user: UserPreview) => {
      setOpening(user.id);
      setOpenError(null);
      try {
        const room = await createDirectRoom(user.username);
        await reload(true, room.id);
        setActiveRoom(room);
        router.push(`/chat/${room.id}`);
      } catch (err) {
        setOpenError(
          err instanceof Error ? err.message : 'Не удалось открыть личку',
        );
      } finally {
        setOpening(null);
      }
    },
    [reload, setActiveRoom],
  );

  const invite = useCallback(async (contact: InvitableContact) => {
    try {
      await Share.share({ message: inviteMessage(), title: contact.name });
    } catch {
      // Пользователь отменил шаринг — это не ошибка.
    }
  }, []);

  const canInvite = invitable.length > 0;
  const noContacts = registered.length === 0 && !canInvite;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Из контактов</Text>
          <Text style={styles.subtitle}>
            Номера не передаются — только необратимый хэш
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {permission !== 'granted' ? (
            <View style={styles.permBox}>
              <View style={styles.permIcon}>
                <Ionicons
                  name="people-outline"
                  size={26}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.permText}>
                Чтобы найти друзей, разрешите доступ к телефонной книге. Без
                доступа приложение продолжит работать как обычно.
              </Text>
              <PrimaryButton
                label="Разрешить доступ"
                onPress={() => void requestAccess()}
              />
            </View>
          ) : (
            <PrimaryButton
              label={importing ? 'Ищем…' : 'Обновить контакты'}
              onPress={() => void startImport()}
              loading={importing}
              disabled={importing}
            />
          )}

          {progress ? (
            <Text style={styles.progress}>
              Ищем {progress.done} из {progress.total}…
            </Text>
          ) : null}

          {!!openError && <Text style={styles.error}>{openError}</Text>}

          {needsPhone ? (
            <View style={styles.phoneBox}>
              <Text style={styles.phoneTitle}>Укажите свой номер</Text>
              <Text style={styles.phoneHint}>
                Он нужен, чтобы вас могли найти друзья. Хранится только хэш.
              </Text>
              <TextInput
                style={styles.phoneInput}
                placeholder="+7 900 123-45-67"
                placeholderTextColor={colors.textMuted}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
              />
              <PrimaryButton
                label="Сохранить номер"
                onPress={() => void savePhone()}
                disabled={phone.trim().length === 0}
              />
            </View>
          ) : null}

          {!!error && !needsPhone && <Text style={styles.error}>{error}</Text>}

          {stats ? (
            <Text style={styles.diagnostics}>
              Телефонов: {stats.scanned} · уникальных: {stats.unique} · в
              приложении: {stats.registered}
              {stats.truncated ? ' · список неполный' : ''}
            </Text>
          ) : null}

          {/* === Уже в приложении === */}
          <Text style={styles.sectionTitle}>
            УЖЕ В AURORA{registered.length > 0 ? ` · ${registered.length}` : ''}
          </Text>
          {registered.length === 0 ? (
            <Text style={styles.hint}>
              {permission !== 'granted'
                ? 'Разрешите доступ, чтобы увидеть знакомых.'
                : stats
                  ? 'Никого из ваших контактов здесь пока нет.'
                  : 'Нажмите «Обновить контакты», чтобы найти знакомых.'}
            </Text>
          ) : (
            registered.map((user) => (
              <Pressable
                key={user.id}
                style={styles.userRow}
                onPress={() => void openChat(user)}
                disabled={opening !== null}
              >
                <View style={styles.avatar}>
                  {opening === user.id ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.avatarText}>
                      {toInitials(user.username)}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName} numberOfLines={1}>
                    @{user.username}
                  </Text>
                  <Text style={styles.userHint}>Нажмите, чтобы написать</Text>
                </View>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={20}
                  color={colors.primary}
                />
              </Pressable>
            ))
          )}

          {/* === Можно пригласить === */}
          {canInvite ? (
            <>
              <Text style={styles.sectionTitle}>
                ПРИГЛАСИТЬ В AURORA · {invitable.length}
              </Text>
              {invitable.map((contact) => (
                <Pressable
                  key={contact.id}
                  style={styles.userRow}
                  onPress={() => void invite(contact)}
                >
                  <View style={[styles.avatar, styles.inviteAvatar]}>
                    <Text style={styles.avatarText}>
                      {toInitials(contact.name)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.userName} numberOfLines={1}>
                      {contact.name}
                    </Text>
                    <Text style={styles.userHint} numberOfLines={1}>
                      {contact.phone}
                    </Text>
                  </View>
                  <Ionicons
                    name="person-add-outline"
                    size={20}
                    color={colors.textMuted}
                  />
                </Pressable>
              ))}
            </>
          ) : null}

          {noContacts && permission === 'granted' && stats ? (
            <Text style={styles.hint}>
              Телефонная книга пуста или в ней только ваши собственные номера.
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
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

  permBox: {
    gap: 12,
    backgroundColor: colors.bgLight,
    borderRadius: 16,
    padding: 16,
  },
  permIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permText: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },

  progress: {
    fontSize: 13,
    color: colors.primary,
    paddingVertical: 10,
    fontWeight: '600',
  },
  error: { fontSize: 13, color: colors.danger, paddingVertical: 8 },

  phoneBox: {
    gap: 10,
    backgroundColor: colors.bgLight,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
  },
  phoneTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  phoneHint: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  phoneInput: {
    backgroundColor: colors.bgWhite,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderColor,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.textPrimary,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginTop: 24,
    marginBottom: 8,
  },
  hint: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  diagnostics: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 12,
  },

  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteAvatar: { backgroundColor: colors.borderColor },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  userHint: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
});
