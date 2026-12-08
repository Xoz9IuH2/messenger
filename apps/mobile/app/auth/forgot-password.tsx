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
import { Link } from 'expo-router';
import { Limits } from '@messenger/shared';
import { AuthInput } from '../../components/AuthInput';
import { PrimaryButton } from '../../components/PrimaryButton';
import { useAuth } from '../../hooks/useAuth';
import type { ThemeColors } from '../../theme/colors';
import { useStyles } from '../../theme/theme';

export default function ForgotPasswordScreen() {
  const styles = useStyles(stylesFor);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const { forgotPassword, loading, error } = useAuth();

  const handleSubmit = async () => {
    setLocalError(null);
    const cleanEmail = email.trim();

    if (!cleanEmail || cleanEmail.length > Limits.emailMax) {
      setLocalError('Введите корректный email');
      return;
    }

    try {
      await forgotPassword(cleanEmail);
      setSent(true);
    } catch {
      // Текст ошибки лежит в error из useAuth.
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
            <Text style={styles.title}>Сброс пароля</Text>
            <Text style={styles.subtitle}>
              Пришлём ссылку на привязанный email
            </Text>
          </View>

          <View style={styles.form}>
            {sent ? (
              <Text style={styles.success}>
                Если этот email привязан к аккаунту, письмо со ссылкой уже
                отправлено. Проверьте почту и папку «Спам».
              </Text>
            ) : (
              <>
                <AuthInput
                  icon="mail-outline"
                  placeholder="email@example.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                />

                {!!localError && <Text style={styles.error}>{localError}</Text>}
                {!localError && !!error && (
                  <Text style={styles.error}>{error}</Text>
                )}

                <PrimaryButton
                  label="Отправить ссылку"
                  onPress={handleSubmit}
                  loading={loading}
                />
              </>
            )}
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
    success: {
      color: colors.success,
      fontSize: 14,
      textAlign: 'center',
      lineHeight: 20,
    },
    error: { color: colors.danger, fontSize: 13, textAlign: 'center' },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
    },
    link: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  });
