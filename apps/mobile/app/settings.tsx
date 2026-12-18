import { useCallback, useEffect, useState } from 'react';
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
import { Limits } from '@messenger/shared';
import { SettingToggle } from '../components/SettingToggle';
import { SettingLink } from '../components/SettingLink';
import { useAppUpdates, type UpdateStatus } from '../hooks/useAppUpdates';
import { ConfirmModal } from '../components/ConfirmModal';
import { AuthInput } from '../components/AuthInput';
import { PrimaryButton } from '../components/PrimaryButton';
import { ApiRequestError, apiRequest } from '../lib/api';
import { errorMessage } from '../lib/error-message';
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
  const updates = useAppUpdates();
  const { colors, mode, setMode } = useTheme();
  const styles = useStyles(stylesFor);
  const [push, setPush] = useState(true);
  const [preview, setPreview] = useState(true);
  const [readReceipts, setReadReceipts] = useState(false);
  const [showLogout, setShowLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [email, setEmail] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailBound, setEmailBound] = useState<string | null>(null);
  const [emailErr, setEmailErr] = useState<string | null>(null);

  // При открытии настроек подтягиваем привязанный email с сервера:
  // иначе он показывается как «не привязан» до тех пор, пока не введёшь заново.
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const me = await apiRequest<{ email: string | null }>('/users/me');
        if (alive) setEmailBound(me.email ?? null);
      } catch {
        // не критично: просто останется «не привязан»
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const { logout } = useAuth();

  const handleEmail = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || cleanEmail.length > Limits.emailMax) {
      setEmailErr('Введите корректный email');
      return;
    }

    setEmailErr(null);
    setEmailSaving(true);
    try {
      await apiRequest<void>('/users/me/email', {
        method: 'PATCH',
        body: { email: cleanEmail },
      });
      setEmailBound(cleanEmail);
      setEmail('');
    } catch (e: unknown) {
      if (e instanceof ApiRequestError && e.status === 409) {
        setEmailErr('Этот email уже привязан к другому аккаунту');
      } else if (e instanceof ApiRequestError && e.status === 400) {
        setEmailErr('Некорректный email');
      } else {
        setEmailErr(errorMessage(e, 'Не удалось привязать email'));
      }
    } finally {
      setEmailSaving(false);
    }
  };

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

  const handleUpdatePress = useCallback(async () => {
    if (updates.status.kind === 'ready') {
      await updates.reload();
      return;
    }
    if (updates.status.kind === 'available') {
      await updates.download();
      return;
    }
    await updates.check();
  }, [updates]);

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

        <Text style={styles.sectionTitle}>АККАУНТ</Text>
        <View style={styles.group}>
          <SettingLink
            icon="qr-code-outline"
            title="Войти на другом устройстве"
            subtitle="Подтвердите вход на ПК по QR-коду"
            onPress={() => router.push('/qr-login')}
          />
        </View>
        <View style={styles.emailBlock}>
          <Text style={styles.emailTitle}>Email для восстановления</Text>
          <Text style={styles.emailHint}>
            {emailBound ? `Привязан: ${emailBound}` : 'Не привязан'}
          </Text>
          <AuthInput
            icon="mail-outline"
            placeholder="email@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          {!!emailErr && <Text style={styles.emailError}>{emailErr}</Text>}
          <PrimaryButton
            label={emailBound ? 'Сменить email' : 'Привязать email'}
            onPress={handleEmail}
            loading={emailSaving}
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


        <Text style={styles.sectionTitle}>О приложении</Text>
        <View style={styles.group}>
          <View style={styles.updateRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.updateTitle}>
                Версия {updates.currentVersion ?? '—'}
              </Text>
              <Text style={styles.updateHint}>{updateStatusText(updates.status)}</Text>
            </View>
            <Pressable
              style={styles.updateButton}
              onPress={() => void handleUpdatePress()}
              disabled={isUpdateBusy(updates.status)}
            >
              <Text style={styles.updateButtonText}>
                {updateButtonLabel(updates.status)}
              </Text>
            </Pressable>
          </View>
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

function updateStatusText(status: UpdateStatus): string {
  switch (status.kind) {
    case 'checking':
      return 'Проверяем обновления…';
    case 'available':
      return status.description ?? 'Доступна новая версия';
    case 'downloading':
      return 'Скачиваем…';
    case 'ready':
      return 'Обновление готово — перезапустите приложение';
    case 'up-to-date':
      return 'У вас последняя версия';
    case 'error':
      return status.message;
    default:
      return 'Проверьте наличие обновлений';
  }
}

function updateButtonLabel(status: UpdateStatus): string {
  switch (status.kind) {
    case 'checking':
      return 'Проверка';
    case 'available':
      return 'Скачать';
    case 'downloading':
      return 'Загрузка';
    case 'ready':
      return 'Перезапустить';
    default:
      return 'Проверить';
  }
}

function isUpdateBusy(status: UpdateStatus): boolean {
  return status.kind === 'checking' || status.kind === 'downloading';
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
  emailBlock: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 10,
  },
  emailTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  emailHint: { fontSize: 12, color: colors.textMuted },
  emailError: { color: colors.danger, fontSize: 13 },
  updateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  updateTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  updateHint: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  updateButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  updateButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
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
