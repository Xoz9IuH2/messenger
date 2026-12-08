import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { apiRequest } from '../lib/api';
import { errorMessage } from '../lib/error-message';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

/**
 * Вход на другом устройстве.
 *
 * Два способа попасть сюда:
 * 1. Из «Профиль → Настройки» — открывается сканер, наводим камеру на QR на ПК.
 * 2. По deep-link `messenger://qr-login?code=...` — система открывает приложение
 *    с уже распознанным кодом, подтверждение происходит сразу.
 *
 * Подтвердить вход может только авторизованный пользователь: запрос идёт с JWT.
 * Экран защищён общим правилом роутера — без входа сюда не пустит.
 */
export default function QrLoginScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const codeParam = Array.isArray(params.code) ? params.code[0] : params.code;

  const [permission, requestPermission] = useCameraPermissions();
  const [stage, setStage] = useState<'scanning' | 'approving' | 'done' | 'error'>(
    'scanning',
  );
  const [message, setMessage] = useState<string | null>(null);
  // Защита от повторного сканирования: камера сыплет кадры очень часто.
  const handledRef = useRef(false);

  const approve = useCallback(async (code: string) => {
    if (handledRef.current) return;
    handledRef.current = true;
    setStage('approving');
    setMessage(null);
    try {
      await apiRequest<void>('/auth/qr/approve', {
        method: 'POST',
        body: { code },
      });
      setStage('done');
    } catch (e: unknown) {
      setStage('error');
      setMessage(errorMessage(e, 'Не удалось подтвердить вход'));
    }
  }, []);

  // Код пришёл из deep-link — подтверждаем сразу, сканер не нужен.
  useEffect(() => {
    if (codeParam) void approve(codeParam);
  }, [codeParam, approve]);

  const handleScan = useCallback(
    (data: string) => {
      const code = extractCode(data);
      if (code) void approve(code);
    },
    [approve],
  );

  const retry = useCallback(() => {
    handledRef.current = false;
    setMessage(null);
    setStage('scanning');
  }, []);

  const close = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Вход на другом устройстве</Text>
        <View style={{ width: 26 }} />
      </View>

      {stage === 'scanning' ? (
        <Scanning
          permission={permission}
          requestPermission={requestPermission}
          onScan={handleScan}
        />
      ) : stage === 'approving' ? (
        <Result
          icon="sync-outline"
          color={colors.primary}
          title="Подтверждаем вход…"
          subtitle="Секунду, отправляем подтверждение"
          loading
        />
      ) : stage === 'done' ? (
        <>
          <Result
            icon="checkmark-circle"
            color={colors.primary}
            title="Готово!"
            subtitle="Вход на другом устройстве подтверждён"
          />
          <View style={styles.footer}>
            <Pressable style={styles.doneBtn} onPress={close}>
              <Text style={styles.doneText}>Завершить</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Result
            icon="close-circle"
            color={colors.danger}
            title="Не получилось"
            subtitle={message ?? 'QR-код недействителен или истёк'}
          />
          <View style={styles.footer}>
            <Pressable style={styles.retryBtn} onPress={retry}>
              <Text style={styles.retryText}>Сканировать снова</Text>
            </Pressable>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

function Scanning({
  permission,
  requestPermission,
  onScan,
}: {
  permission: ReturnType<typeof useCameraPermissions>[0];
  requestPermission: ReturnType<typeof useCameraPermissions>[1];
  onScan: (data: string) => void;
}) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="camera-outline" size={56} color={colors.textMuted} />
        <Text style={styles.permTitle}>Нужен доступ к камере</Text>
        <Text style={styles.permText}>
          Разрешите доступ, чтобы отсканировать QR-код с экрана компьютера.
        </Text>
        <Pressable style={styles.doneBtn} onPress={() => void requestPermission()}>
          <Text style={styles.doneText}>Разрешить камеру</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.scannerWrap}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => onScan(data)}
      />
      <View style={styles.overlay}>
        <View style={styles.frame} />
        <Text style={styles.scanHint}>
          Наведите камеру на QR-код на экране компьютера
        </Text>
      </View>
    </View>
  );
}

function Result({
  icon,
  color,
  title,
  subtitle,
  loading,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  subtitle: string;
  loading?: boolean;
}) {
  const styles = useStyles(stylesFor);

  return (
    <View style={styles.center}>
      {loading ? (
        <ActivityIndicator color={color} size="large" />
      ) : (
        <Ionicons name={icon} size={64} color={color} />
      )}
      <Text style={styles.resultTitle}>{title}</Text>
      <Text style={styles.resultSubtitle}>{subtitle}</Text>
    </View>
  );
}

/** Из отсканированного текста достаём код: deep-link или «сырой» код. */
function extractCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = Linking.parse(trimmed);
    const value = parsed.queryParams?.code;
    const code = Array.isArray(value) ? value[0] : value;
    if (typeof code === 'string' && code) return code;
  } catch {
    // Не URL — ниже попробуем как «сырой» код.
  }

  return /^[A-Za-z0-9_-]{16,128}$/.test(trimmed) ? trimmed : null;
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bgWhite },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    headerTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      paddingHorizontal: 32,
    },
    permTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
      marginTop: 8,
    },
    permText: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    scannerWrap: { flex: 1, overflow: 'hidden' },
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 24,
    },
    frame: {
      width: 240,
      height: 240,
      borderWidth: 3,
      borderColor: '#fff',
      borderRadius: 24,
      backgroundColor: 'rgba(255,255,255,0.06)',
    },
    scanHint: {
      color: '#fff',
      fontSize: 14,
      textAlign: 'center',
      paddingHorizontal: 40,
      textShadowColor: 'rgba(0,0,0,0.6)',
      textShadowRadius: 6,
    },
    resultTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
    resultSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    footer: { paddingHorizontal: 20, paddingBottom: 12 },
    doneBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 15,
      paddingHorizontal: 26,
      borderRadius: 16,
      alignItems: 'center',
      marginTop: 8,
    },
    doneText: { color: '#fff', fontSize: 16, fontWeight: '700' },
    retryBtn: {
      paddingVertical: 15,
      borderRadius: 16,
      alignItems: 'center',
      backgroundColor: colors.bgLight,
    },
    retryText: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  });
