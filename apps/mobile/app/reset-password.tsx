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
import { Link, useLocalSearchParams } from 'expo-router';
import { Limits } from '@messenger/shared';
import { AuthInput } from '../components/AuthInput';
import { PrimaryButton } from '../components/PrimaryButton';
import { useAuth } from '../hooks/useAuth';
import type { ThemeColors } from '../theme/colors';
import { useStyles } from '../theme/theme';

/**
 * Публичный экран из письма: `messenger://reset-password?token=...`.
 * Успешный сброс отзывает все сессии, `resetPassword` сам чистит токен,
 * закрывает сокет и уводит на `/auth/login`.
 */
export default function ResetPasswordScreen() {
  const styles = useStyles(stylesFor);
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token.trim() : '';

  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const { resetPassword, loading, error } = useAuth();

  const handleSubmit = async () => {
    setLocalError(null);

    if (password.length < Limits.passwordMin) {
      setLocalError(`Пароль от ${Limits.passwordMin} символов`);
      return;
    }
    if (password.length > Limits.passwordMax) {
      setLocalError(`Пароль не длиннее ${Limits.passwordMax} символов`);
      return;
    }
    if (password !== password2) {
      setLocalError('Пароли не совпадают');
      return;
    }

    try {
      await resetPassword(token, password);
    } catch {
      // Текст ошибки лежит в error из useAuth.
    }
  };

  if (!token) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={[styles.content, styles.center]}>
          <Text style={styles.title}>Ссылка недействительна</Text>
          <Text style={styles.subtitle}>
            В ссылке нет токена. Запросите письмо заново.
          </Text>
          <Link href="/auth/forgot-password" asChild>
            <Pressable style={styles.linkWrap}>
              <Text style={styles.link}>Запросить новую ссылку</Text>
            </Pressable>
          </Link>
        </View>
      </SafeAreaView>
    );
  }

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
            <Text style={styles.title}>Новый пароль</Text>
            <Text style={styles.subtitle}>
              После смены все устройства выйдут из аккаунта
            </Text>
          </View>

          <View style={styles.form}>
            <AuthInput
              icon="lock-closed-outline"
              placeholder={`Новый пароль (от ${Limits.passwordMin} символов)`}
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
            {!localError && !!error && <Text style={styles.error}>{error}</Text>}

            <PrimaryButton
              label="Сменить пароль"
              onPress={handleSubmit}
              loading={loading}
            />
          </View>

          <View style={styles.footer}>
            <Link href="/auth/login" asChild>
              <Pressable>
                <Text style={styles.link}>Вернуться ко входу</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bgWhite },
    content: { flex: 1, padding: 24, justifyContent: 'space-between' },
    center: { justifyContent: 'center', alignItems: 'center', gap: 12 },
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
    subtitle: {
      fontSize: 14,
      color: colors.textMuted,
      marginTop: 4,
      textAlign: 'center',
    },
    form: { gap: 12 },
    error: { color: colors.danger, fontSize: 13, textAlign: 'center' },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
    },
    linkWrap: { marginTop: 8 },
    link: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  });
