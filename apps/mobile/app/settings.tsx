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
import { ConfirmModal } from '../components/ConfirmModal';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useTheme, type ThemeMode } from '../theme/theme';
import { useAuth } from '../hooks/useAuth';

const THEME_OPTIONS: {
  mode: ThemeMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { mode: 'system', label: 'Системная', icon: 'phone-portrait-outline' },
  { mode: 'light', label: 'Светлая', icon: 'sunny-outline' },
  { mode: 'dark', label: 'Тёмная', icon: 'moon-outline' },
];

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const styles = useStyles(stylesFor);
  const [push, setPush] = useState(true);
  const [preview, setPreview] = useState(true);
  const [readReceipts, setReadReceipts] = useState(false);
  const [showLogout, setShowLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { logout } = useAuth();

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setShowLogout(false);
      router.replace('/auth/login');
    } finally {
      setLoggingOut(false);
    }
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
          <View style={styles.themeBlock}>
            <View style={styles.themeIconWrap}>
              <Ionicons
                name="color-palette-outline"
                size={20}
                color={colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.themeTitle}>Оформление</Text>
              <View style={styles.themeOptions}>
                {THEME_OPTIONS.map((opt) => {
                  const active = mode === opt.mode;
                  return (
                    <Pressable
                      key={opt.mode}
                      onPress={() => setMode(opt.mode)}
                      style={[
                        styles.themeOption,
                        active && styles.themeOptionActive,
                      ]}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={14}
                        color={active ? '#fff' : colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.themeOptionText,
                          active && styles.themeOptionTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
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

        <Pressable style={styles.logout} onPress={() => setShowLogout(true)}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={styles.logoutText}>Выйти из аккаунта</Text>
        </Pressable>
      </ScrollView>

      <ConfirmModal
        visible={showLogout}
        title="Выйти из аккаунта?"
        message="Push-уведомления будут отключены, кэш контактов очищен. Войти можно будет снова в любой момент."
        confirmLabel="Выйти"
        destructive
        loading={loggingOut}
        onConfirm={() => void handleLogout()}
        onCancel={() => {
          if (!loggingOut) setShowLogout(false);
        }}
      />
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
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
  themeBlock: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderColor,
  },
  themeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  themeOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  themeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: colors.primaryBg,
  },
  themeOptionActive: { backgroundColor: colors.primary },
  themeOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  themeOptionTextActive: { color: '#fff' },
});