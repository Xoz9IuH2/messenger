import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SettingToggle } from '../components/SettingToggle';
import { SettingLink } from '../components/SettingLink';
import { colors } from '../theme/colors';
import { useAuth } from '../hooks/useAuth';

export default function SettingsScreen() {
  const [push, setPush] = useState(true);
  const [preview, setPreview] = useState(true);
  const [readReceipts, setReadReceipts] = useState(false);
  const { logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    router.replace('/auth/login');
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
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Настройки</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionTitle}>УВЕДОМЛЕНИЯ</Text>
        <View style={styles.group}>
          <SettingToggle
            icon="notifications-outline"
            title="Push-уведомления"
            subtitle="Звук и вибрация"
            value={push}
            onChange={setPush}
          />
          <SettingToggle
            icon="chatbubble-ellipses-outline"
            title="Текст в уведомлении"
            subtitle="Показывать превью сообщения"
            value={preview}
            onChange={setPreview}
          />
        </View>

        <Text style={styles.sectionTitle}>ПРИВАТНОСТЬ</Text>
        <View style={styles.group}>
          <SettingToggle
            icon="lock-closed-outline"
            title="Отчёты о прочтении"
            subtitle="Показывать галочки собеседнику"
            value={readReceipts}
            onChange={setReadReceipts}
          />
          <SettingLink
            icon="key-outline"
            title="Код-пароль и биометрия"
            subtitle="Включён Face ID"
          />
        </View>

        <Text style={styles.sectionTitle}>ПРИЛОЖЕНИЕ</Text>
        <View style={styles.group}>
          <SettingLink
            icon="color-palette-outline"
            title="Оформление"
            subtitle="Аметист · размер текста 16"
          />
          <SettingLink
            icon="language-outline"
            title="Язык"
            subtitle="Русский"
          />
          <SettingLink
            icon="server-outline"
            title="Данные и память"
            subtitle="Занято 1,2 ГБ"
          />
          <SettingLink
            icon="help-circle-outline"
            title="Помощь"
            subtitle="FAQ и поддержка"
          />
        </View>

        <Pressable style={styles.logout} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={styles.logoutText}>Выйти из аккаунта</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginTop: 18,
    marginBottom: 4,
    marginHorizontal: 20,
  },
  group: {
    backgroundColor: colors.bgWhite,
  },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    marginHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: colors.bgLight,
  },
  logoutText: { color: colors.danger, fontWeight: '600', fontSize: 15 },
});