import { useEffect, useState } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { getToken } from '../lib/auth-storage';
import { onAuthChanged } from '../lib/auth-events';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { useGlobalChatEvents } from '../hooks/useGlobalChatEvents';
import { ChatsProvider } from '../lib/chats-context';
import { colors } from '../theme/colors';

export default function RootLayout() {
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
        if (token) connectSocket(token);
      })();
    } else {
      disconnectSocket();
    }
  }, [ready, authed]);

  useGlobalChatEvents();

  useEffect(() => {
    if (!ready) return;

    const inAuthGroup = segments[0] === 'auth';

    if (!authed && !inAuthGroup) {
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
      <StatusBar style="dark" />
      <ChatsProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </ChatsProvider>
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