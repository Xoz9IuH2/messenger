import { useEffect, useState } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { getToken, removeToken } from '../lib/auth-storage';
import { onAuthChanged, emitAuthChanged } from '../lib/auth-events';
import { setUnauthorizedHandler } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { configureNotifications, registerForPush } from '../lib/push';
import { useGlobalChatEvents } from '../hooks/useGlobalChatEvents';
import { ChatsProvider } from '../lib/chats-context';
import { PresenceProvider } from '../lib/presence-context';
import type { ThemeColors } from '../theme/colors';
import {
  ThemeProvider,
  useStyles,
  useTheme,
  useThemeColors,
} from '../theme/theme';

/** Открыть чат из пуша: сервер кладёт id комнаты в data.roomId. */
function openChatFromData(data: unknown): void {
  if (typeof data !== 'object' || data === null) return;
  const roomId = (data as Record<string, unknown>).roomId;
  if (typeof roomId === 'string' && roomId) {
    router.push(`/chat/${roomId}`);
  }
}

export default function RootLayout() {
  return (
    // Свой провайдер с initialMetrics: системные отступы (в т.ч. нижняя
    // навигационная панель Android в edge-to-edge) доступны с первого кадра,
    // и таб-бар не перекрывается кнопками системы.
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { scheme } = useTheme();
  const segments = useSegments();
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    let mounted = true;

    const check = async () => {
      const token = await getToken();
      if (!mounted) return;
      setAuthed(!!token);
      setReady(true);
    };

    check();
    const unsub = onAuthChanged(check);

    return () => {
      mounted = false;
      unsub();
    };
  }, [segments]);

  useEffect(() => {
    if (!ready) return;

    if (authed) {
      (async () => {
        const token = await getToken();
        if (token) {
          connectSocket(token);
          // Регистрируем push при каждом старте и после логина. Повторный
          // POST идемпотентен; если разрешение не дано — просто пропускаем.
          try {
            await registerForPush();
          } catch {
            // Без пушей приложение продолжает работать.
          }
        }
      })();
    } else {
      disconnectSocket();
    }
  }, [ready, authed]);

  // Протух токен (любой запрос вернул 401) — чистим сессию, эффект ниже
  // сам выкинет на экран входа.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void removeToken().then(() => emitAuthChanged());
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Обработчик уведомлений — один раз за запуск.
  useEffect(() => {
    configureNotifications();
  }, []);

  // Тап по уведомлению (приложение живо) открывает нужный чат.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      openChatFromData(res.notification.request.content.data);
    });
    return () => sub.remove();
  }, []);

  // Холодный старт из пуша: приложение подняли тапом по уведомлению.
  // getLastNotificationResponseAsync недоступен в вебе — там просто пропускаем.
  useEffect(() => {
    if (!ready || !authed || Platform.OS === 'web') return;
    void (async () => {
      try {
        const res = await Notifications.getLastNotificationResponseAsync();
        if (res) openChatFromData(res.notification.request.content.data);
      } catch {
        // Без уведомлений приложение работает как обычно.
      }
    })();
  }, [ready, authed]);

  useGlobalChatEvents();

  useEffect(() => {
    if (!ready) return;

    const inAuthGroup = segments[0] === 'auth';
    // Экран сброса пароля открывается по ссылке из письма и не требует входа.
    const isResetRoute = segments[0] === 'reset-password';

    if (!authed && !inAuthGroup && !isResetRoute) {
      router.replace('/auth/login');
    } else if (authed && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [ready, authed, segments]);

  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ChatsProvider>
        <PresenceProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </PresenceProvider>
      </ChatsProvider>
    </GestureHandlerRootView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgWhite,
  },
});