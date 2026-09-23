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
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '../../components/Avatar';
import {
  useProfile,
  AVATAR_THEMES,
  AvatarTheme,
} from '../../hooks/useProfile';
import { colors, gradients } from '../../theme/colors';

export default function ProfileScreen() {
  const { data } = useProfile();
  const [theme, setTheme] = useState<AvatarTheme>('amethyst');

  if (!data) return <SafeAreaView style={styles.safe} />;

  const activeColor =
    AVATAR_THEMES.find((t) => t.id === theme)?.color ?? colors.primary;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Профиль</Text>
        <Pressable style={styles.editBtn}>
          <Ionicons name="pencil-outline" size={14} color={colors.primary} />
          <Text style={styles.editText}>Изменить</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(300)} style={styles.hero}>
          <View>
            <Avatar
              initials={data.initials}
              size={110}
              color={activeColor}
            />
            <Pressable style={styles.avatarEdit}>
              <Ionicons name="image-outline" size={16} color="#fff" />
            </Pressable>
          </View>

          <Text style={styles.name}>{data.name}</Text>
          <Text style={styles.username}>{data.username}</Text>
          <Text style={styles.bio}>{data.bio}</Text>
        </Animated.View>

        <Text style={styles.sectionTitle}>ОФОРМЛЕНИЕ АВАТАРА</Text>
        <View style={styles.themesRow}>
          {AVATAR_THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <ThemeDot
                key={t.id}
                color={t.color}
                label={t.label}
                active={active}
                onPress={() => setTheme(t.id)}
              />
            );
          })}
        </View>

        <Animated.View entering={FadeIn.delay(120).duration(300)}>
          <Pressable>
            <LinearGradient
              colors={gradients.wallet}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.walletCard}
            >
              <View style={styles.walletIcon}>
                <Ionicons name="wallet-outline" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.walletTitle}>Крипто-кошелёк</Text>
                <Text style={styles.walletSubtitle}>
                  Баланс ${formatUsd(data.walletBalanceUsd)} ·{' '}
                  {data.walletAssetsCount} активов
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#fff" />
            </LinearGradient>
          </Pressable>
        </Animated.View>

        <MenuItem
          icon="bookmark-outline"
          title="Избранное"
          subtitle={`${data.favoritesCount} сохранённых сообщений`}
        />
        <MenuItem
          icon="settings-outline"
          title="Настройки"
          subtitle="Уведомления, приватность"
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
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPressIn={() => (scale.value = withSpring(0.9))}
      onPressOut={() => (scale.value = withSpring(1))}
      onPress={onPress}
      style={styles.themeWrap}
    >
      <Animated.View
        style={[
          styles.themeDot,
          { backgroundColor: color },
          active && styles.themeDotActive,
          animStyle,
        ]}
      >
        {active && <Ionicons name="checkmark" size={22} color="#fff" />}
      </Animated.View>
      <Text
        style={[styles.themeLabel, active && { color: colors.primary }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function MenuItem({
  icon,
  title,
  subtitle,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
}) {
  return (
    <Pressable style={styles.menuRow}>
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={colors.textMuted}
      />
    </Pressable>
  );
}

function formatUsd(n: number) {
  return n
    .toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, ' ');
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
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  editText: { color: colors.primary, fontSize: 13, fontWeight: '600' },

  content: { paddingHorizontal: 20, paddingBottom: 40 },

  hero: { alignItems: 'center', paddingVertical: 16, gap: 6 },
  avatarEdit: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#fff',
  },
  name: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 8,
  },
  username: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  bio: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginTop: 20,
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

  walletCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 18,
    marginTop: 12,
  },
  walletIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  walletSubtitle: { color: '#ede9fe', fontSize: 12, marginTop: 2 },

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