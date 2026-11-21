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

export default function RegisterScreen() {
  const styles = useStyles(stylesFor);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const { register, loading, error } = useAuth();
  const [localError, setLocalError] = useState<string | null>(null);

  const handleRegister = async () => {
    setLocalError(null);
    const cleanUsername = stripAt(username);

    if (cleanUsername.length < Limits.usernameMin) {
      setLocalError(`Имя от ${Limits.usernameMin} символов`);
      return;
    }
    if (password.length < Limits.passwordMin) {
      setLocalError(`Пароль от ${Limits.passwordMin} символов`);
      return;
    }
    if (password !== password2) {
      setLocalError('Пароли не совпадают');
      return;
    }

    try {
      await register(cleanUsername, password);
      router.replace('/(tabs)');
    } catch {
      // ошибка в error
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
            <Text style={styles.title}>Создать аккаунт</Text>
            <Text style={styles.subtitle}>Присоединяйтесь к Aurora</Text>
          </View>

          <View style={styles.form}>
            <AuthInput
              icon="at-outline"
              placeholder="@username"
              autoCapitalize="none"
              autoCorrect={false}
              value={username}
              onChangeText={setUsername}
            />
            <AuthInput
              icon="lock-closed-outline"
              placeholder={`Пароль (от ${Limits.passwordMin} символов)`}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <AuthInput
              icon="lock-closed-outline"
              placeholder="Повторите пароль"
              secureTextEntry
              value={password2}
              onChangeText={setPassword2}
            />

            {!!localError && <Text style={styles.error}>{localError}</Text>}
            {!localError && !!error && (
              <Text style={styles.error}>{error}</Text>
            )}

            <PrimaryButton
              label="Создать аккаунт"
              onPress={handleRegister}
              loading={loading}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Уже есть аккаунт? </Text>
            <Link href="/auth/login" asChild>
              <Pressable>
                <Text style={styles.link}>Войти</Text>
              </Pressable>
            </Link>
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
  title: { fontSize: 28, fontWeight: '800', color: colors.textPrimary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4 },
  form: { gap: 12 },
  error: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: { color: colors.textMuted, fontSize: 14 },
  link: { color: colors.primary, fontSize: 14, fontWeight: '700' },
});