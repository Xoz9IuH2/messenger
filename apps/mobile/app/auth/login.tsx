import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, router } from 'expo-router';
import { Limits } from '@messenger/shared';
import { AuthInput } from '../../components/AuthInput';
import { PrimaryButton } from '../../components/PrimaryButton';
import { useAuth } from '../../hooks/useAuth';
import type { ThemeColors } from '../../theme/colors';
import { useStyles } from '../../theme/theme';
import { stripAt } from '../../lib/format';

export default function LoginScreen() {
  const styles = useStyles(stylesFor);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { login, loading, error } = useAuth();
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLocalError(null);
    const cleanUsername = stripAt(username);
    const cleanEmail = email.trim();

    // Вход: пользователь сам выбирает — имя пользователя или email.
    const filled = [cleanUsername, cleanEmail].filter(Boolean);
    if (filled.length === 0) {
      setLocalError('Введите имя пользователя или email');
      return;
    }
    if (filled.length > 1) {
      setLocalError('Заполните только одно поле: имя или email');
      return;
    }
    if (cleanUsername && cleanUsername.length < Limits.usernameMin) {
      setLocalError(`Имя от ${Limits.usernameMin} символов`);
      return;
    }
    if (password.length < Limits.passwordMin) {
      setLocalError(`Пароль от ${Limits.passwordMin} символов`);
      return;
    }

    try {
      await login(cleanUsername || cleanEmail, password);
      router.replace('/(tabs)');
    } catch {
      // ошибка в error из useAuth
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Text style={styles.logoText}>A</Text>
            </View>
            <Text style={styles.title}>Aurora</Text>
            <Text style={styles.subtitle}>Войдите, чтобы продолжить</Text>
          </View>

          <View style={styles.form}>
            <AuthInput
              icon="at-outline"
              placeholder="Имя пользователя"
              autoCapitalize="none"
              autoCorrect={false}
              value={username}
              onChangeText={setUsername}
            />
            <AuthInput
              icon="mail-outline"
              placeholder="Email"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />
            <Text style={styles.hint}>
              Заполните имя пользователя или email — по чему удобнее
            </Text>
            <AuthInput
              icon="lock-closed-outline"
              placeholder={`Пароль (от ${Limits.passwordMin} символов)`}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {!!localError && <Text style={styles.error}>{localError}</Text>}
            {!localError && !!error && (
              <Text style={styles.error}>{error}</Text>
            )}

            <PrimaryButton
              label="Войти"
              onPress={handleLogin}
              loading={loading}
            />
          </View>

          <View style={styles.footer}>
            <Link href="/auth/forgot-password" asChild>
              <Pressable>
                <Text style={styles.link}>Забыли пароль?</Text>
              </Pressable>
            </Link>
            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Нет аккаунта? </Text>
              <Link href="/auth/register" asChild>
                <Pressable>
                  <Text style={styles.link}>Зарегистрироваться</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  content: { flex: 1, padding: 24, justifyContent: 'space-between' },
  brand: { alignItems: 'center', marginTop: 60 },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logoText: { color: '#fff', fontSize: 40, fontWeight: '800' },
  title: { fontSize: 28, fontWeight: '800', color: colors.textPrimary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  form: { gap: 12 },
  error: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  footer: {
    alignItems: 'center',
    gap: 8,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: { color: colors.textMuted, fontSize: 14 },
  link: { color: colors.primary, fontSize: 14, fontWeight: '700' },
});