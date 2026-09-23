import { useEffect, useState } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { getToken } from '../lib/auth-storage';
import { colors } from '../theme/colors';

export default function RootLayout() {
  const segments = useSegments();
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);

  // Проверяем токен при старте и при каждой смене навигации
  useEffect(() => {
    let mounted = true;

    (async () => {
      const token = await getToken();
      if (!mounted) return;
      setAuthed(!!token);
      setReady(true);
    })();

    return () => {
      mounted = false;
    };
  }, [segments]);

  // Редирект в зависимости от авторизации
  useEffect(() => {
    if (!ready) return;

    const inAuthGroup = segments[0] === 'auth';

    if (!authed && !inAuthGroup) {
      router.replace('/auth/login');
    } else if (authed && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [ready, authed, segments]);

  // Пока проверяем токен — показываем сплэш
  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgWhite,
  },
});