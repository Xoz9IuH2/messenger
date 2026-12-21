import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Avatar } from '../../components/Avatar';
import {
  useProfile,
  AVATAR_THEMES,
  AvatarTheme,
} from '../../hooks/useProfile';
import type { ThemeColors } from '../../theme/colors';
import { useStyles, useThemeColors } from '../../theme/theme';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { apiRequest } from '../../lib/api';
import { getUser, saveUser } from '../../lib/auth-storage';
import { errorMessage } from '../../lib/error-message';
import { guessMime, uploadAttachment } from '../../lib/upload';
import type { User, UserProfile } from '@messenger/shared';

export default function ProfileScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { data, loading, refresh } = useProfile();
  const [theme, setTheme] = useState<AvatarTheme>('amethyst');
  const [avatarBusy, setAvatarBusy] = useState(false);

  /** Сохраняет новый avatarUrl в профиль на сервере и в локальном кэше. */
  const applyAvatar = async (avatarUrl: string | null) => {
    const profile = await apiRequest<UserProfile>('/users/me/avatar', {
      method: 'PATCH',
      body: { avatarUrl },
    });
    const cached = await getUser<User>();
    if (cached) {
      await saveUser({ ...cached, avatarUrl: profile.avatarUrl ?? null });
    }
    await refresh();
  };

  const pickAvatar = async () => {
    if (avatarBusy) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      setAvatarBusy(true);
      const name = asset.fileName ?? `avatar-${Date.now()}.jpg`;
      const uploaded = await uploadAttachment({
        uri: asset.uri,
        name,
        mime: asset.mimeType ?? guessMime(name, 'image/jpeg'),
        size: asset.fileSize ?? null,
      });
      await applyAvatar(uploaded.url);
    } catch (e: unknown) {
      Alert.alert('Аватар', errorMessage(e, 'Не удалось загрузить аватар'));
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    try {
      await applyAvatar(null);
    } catch (e: unknown) {
      Alert.alert('Аватар', errorMessage(e, 'Не удалось убрать аватар'));
    } finally {
      setAvatarBusy(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Не удалось загрузить профиль</Text>
        </View>
      </SafeAreaView>
    );
  }

  const activeColor =
    AVATAR_THEMES.find((t) => t.id === theme)?.color ?? colors.primary;

  const registeredAt = new Date(data.createdAt).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Профиль</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(300)} style={styles.hero}>
          <Avatar
            initials={data.initials}
            size={110}
            color={activeColor}
            avatarUrl={data.avatarUrl}
          />

          <Text style={styles.username}>{data.displayUsername}</Text>
          <Text style={styles.registered}>В приложении с {registeredAt}</Text>
          <View style={styles.avatarActions}>
            <Pressable
              onPress={() => void pickAvatar()}
              disabled={avatarBusy}
              style={[styles.avatarBtn, avatarBusy && { opacity: 0.6 }]}
            >
              <Ionicons name="camera-outline" size={16} color="#fff" />
              <Text style={styles.avatarBtnText}>
                {avatarBusy ? 'Загрузка…' : 'Сменить фото'}
              </Text>
            </Pressable>
            {data.avatarUrl ? (
              <Pressable
                onPress={() => void removeAvatar()}
                disabled={avatarBusy}
                style={[styles.avatarBtn, styles.avatarBtnGhost]}
              >
                <Text style={[styles.avatarBtnText, { color: colors.primary }]}>
                  Убрать
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>

        <Text style={styles.sectionTitle}>ОФОРМЛЕНИЕ АВАТАРА</Text>
        <View style={styles.themesRow}>
          {AVATAR_THEMES.map((t) => (
            <ThemeDot
              key={t.id}
              color={t.color}
              label={t.label}
              active={t.id === theme}
              onPress={() => setTheme(t.id)}
            />
          ))}
        </View>

        <Text style={styles.sectionTitle}>АККАУНТ</Text>
        <MenuItem
          icon="settings-outline"
          title="Настройки"
          subtitle="Уведомления, приватность"
          onPress={() => router.push('/settings')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function ThemeDot({
  color,
  label,
  active,
  onPress,
}: {
  color: string;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);

  return (
    <Pressable onPress={onPress} style={styles.themeWrap}>
      <View
        style={[
          styles.themeDot,
          { backgroundColor: color },
          active && styles.themeDotActive,
        ]}
      >
        {active && <Ionicons name="checkmark" size={22} color="#fff" />}
      </View>
      <Text style={[styles.themeLabel, active && { color: colors.primary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function MenuItem({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress?: () => void;
}) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);

  return (
    <Pressable style={styles.menuRow} onPress={onPress}>
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: colors.textMuted },

  header: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },

  content: { paddingHorizontal: 20, paddingBottom: 40 },

  hero: { alignItems: 'center', paddingVertical: 16, gap: 6 },
  username: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 8,
  },
  registered: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 2,
  },
  avatarActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  avatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  avatarBtnGhost: { backgroundColor: colors.primaryBg },
  avatarBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginTop: 24,
    marginBottom: 12,
  },
  themesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  themeWrap: { alignItems: 'center', gap: 6 },
  themeDot: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeDotActive: {
    borderWidth: 3,
    borderColor: colors.primary,
  },
  themeLabel: { fontSize: 12, color: colors.textMuted },

  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderColor,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  menuSubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
});