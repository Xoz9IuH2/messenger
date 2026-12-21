import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Message, Room } from '@messenger/shared';
import { apiRequest, attachmentUrl } from '../lib/api';
import { getToken } from '../lib/auth-storage';
import { errorMessage } from '../lib/error-message';
import { formatPreviewTime, toInitials } from '../lib/format';
import { formatSize } from '../lib/format';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

type Tab = 'about' | 'media' | 'files' | 'links';

const TABS: Array<[Tab, string]> = [
  ['about', 'О чате'],
  ['media', 'Медиа'],
  ['files', 'Файлы'],
  ['links', 'Ссылки'],
];

interface Props {
  visible: boolean;
  room: Room;
  onClose: () => void;
  /** Настройки или галерея изменились — родитель перечитывает чат/список. */
  onChanged: () => void;
  /** Перейти к сообщению в ленте (по ссылке из галереи). */
  onJumpToMessage?: (messageId: string) => void;
}

function roomLabel(room: Room): string {
  if (room.type === 'general') return room.name ?? 'general';
  if (room.type === 'group') return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/**
 * Карточка чата на мобильном: закрепление и уведомления + вкладки-галерея
 * (медиа, файлы, ссылки). Работает и для личек, и для групп.
 */
export function RoomInfoModal({
  visible,
  room,
  onClose,
  onChanged,
  onJumpToMessage,
}: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const [tab, setTab] = useState<Tab>('about');
  const [items, setItems] = useState<Message[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinned, setPinned] = useState(!!room.pinned);
  const [muted, setMuted] = useState(!!room.muted);
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(
    null,
  );

  useEffect(() => {
    setPinned(!!room.pinned);
    setMuted(!!room.muted);
  }, [room.pinned, room.muted]);

  useEffect(() => {
    if (visible) {
      setTab('about');
      setItems(null);
      setError(null);
      setPreview(null);
    }
  }, [visible, room.id]);

  const loadTab = async (next: Tab) => {
    setTab(next);
    setError(null);
    if (next === 'about') {
      setItems(null);
      return;
    }
    setLoading(true);
    try {
      const token = await getToken();
      const found = await apiRequest<Message[]>(
        `/rooms/${room.id}/messages/gallery?filter=${next}&limit=100`,
        { token },
      );
      setItems(found);
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось загрузить галерею'));
      setItems(null);
    } finally {
      setLoading(false);
    }
  };

  const updateSettings = async (patch: { pinned?: boolean; muted?: boolean }) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest<Room>(`/rooms/${room.id}/settings`, {
        method: 'PATCH',
        body: patch,
      });
      if (typeof patch.pinned === 'boolean') setPinned(patch.pinned);
      if (typeof patch.muted === 'boolean') setMuted(patch.muted);
      onChanged();
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось сохранить настройки'));
    } finally {
      setBusy(false);
    }
  };

  const label = roomLabel(room);
  const avatar = room.peer?.avatarUrl ? attachmentUrl(room.peer.avatarUrl) : null;

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={busy ? undefined : onClose}
      >
        <Pressable
          style={styles.backdrop}
          onPress={busy ? undefined : onClose}
        >
          <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
            <View style={styles.head}>
              <View style={styles.avatar}>
                {avatar ? (
                  <Image source={{ uri: avatar }} style={styles.avatarImg} />
                ) : (
                  <Text style={styles.avatarText}>{toInitials(label)}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {label}
                </Text>
                <Text style={styles.subtitle}>
                  {room.type === 'private'
                    ? 'личный чат'
                    : room.type === 'group'
                      ? 'групповой чат'
                      : 'общий чат'}
                </Text>
              </View>
              <Pressable onPress={onClose} hitSlop={10} disabled={busy}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.tabs}>
              {TABS.map(([key, text]) => (
                <Pressable
                  key={key}
                  onPress={() => void loadTab(key)}
                  style={[styles.tab, tab === key && styles.tabActive]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      tab === key && styles.tabTextActive,
                    ]}
                  >
                    {text}
                  </Text>
                </Pressable>
              ))}
            </View>

            {!!error && <Text style={styles.error}>{error}</Text>}

            {tab === 'about' ? (
              <View style={{ gap: 8 }}>
                <Pressable
                  onPress={() => void updateSettings({ pinned: !pinned })}
                  disabled={busy}
                  style={[styles.setting, pinned && styles.settingActive]}
                >
                  <Ionicons
                    name="pin-outline"
                    size={18}
                    color={pinned ? colors.primary : colors.textMuted}
                  />
                  <Text style={styles.settingText}>
                    {pinned ? 'Открепить чат' : 'Закрепить чат'}
                  </Text>
                  <Text style={styles.switchText}>
                    {pinned ? 'вкл' : 'выкл'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void updateSettings({ muted: !muted })}
                  disabled={busy}
                  style={[styles.setting, muted && styles.settingActive]}
                >
                  <Ionicons
                    name={muted ? 'notifications-off-outline' : 'notifications-outline'}
                    size={18}
                    color={muted ? colors.primary : colors.textMuted}
                  />
                  <Text style={styles.settingText}>
                    {muted
                      ? 'Включить уведомления'
                      : 'Отключить уведомления'}
                  </Text>
                  <Text style={styles.switchText}>
                    {muted ? 'выкл' : 'вкл'}
                  </Text>
                </Pressable>
                <Text style={styles.hint}>
                  Закреплённые чаты показываются сверху. В чатах с отключёнными
                  уведомлениями не приходят push-уведомления.
                </Text>
              </View>
            ) : null}

            {tab === 'media' ? (
              loading ? (
                <ActivityIndicator
                  color={colors.primary}
                  style={{ marginVertical: 24 }}
                />
              ) : !items || items.length === 0 ? (
                <Text style={styles.empty}>Пока нет фото и видео</Text>
              ) : (
                <ScrollView contentContainerStyle={styles.grid}>
                  {items.map((m) => {
                    const a = m.attachment;
                    if (!a) return null;
                    const href = attachmentUrl(a.url);
                    const isVideo = a.mime.startsWith('video/');
                    return (
                      <Pressable
                        key={m.id}
                        style={styles.tile}
                        onPress={() => {
                          if (isVideo) {
                            void Linking.openURL(href);
                          } else {
                            setPreview({ url: href, name: a.name });
                          }
                        }}
                      >
                        {isVideo ? (
                          <View style={styles.videoTile}>
                            <Ionicons name="play-circle" size={34} color="#fff" />
                          </View>
                        ) : (
                          <Image
                            source={{ uri: href }}
                            style={styles.tileImg}
                          />
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )
            ) : null}

            {tab === 'files' ? (
              loading ? (
                <ActivityIndicator
                  color={colors.primary}
                  style={{ marginVertical: 24 }}
                />
              ) : !items || items.length === 0 ? (
                <Text style={styles.empty}>Пока нет файлов</Text>
              ) : (
                <ScrollView style={{ maxHeight: 320 }}>
                  {items.map((m) => {
                    const a = m.attachment;
                    if (!a) return null;
                    return (
                      <Pressable
                        key={m.id}
                        style={styles.row}
                        onPress={() => void Linking.openURL(attachmentUrl(a.url))}
                      >
                        <Ionicons
                          name="document-outline"
                          size={22}
                          color={colors.primary}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {a.name}
                          </Text>
                          <Text style={styles.rowMeta}>
                            {formatSize(a.size)} · {formatPreviewTime(m.createdAt)} · @
                            {m.authorUsername}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )
            ) : null}

            {tab === 'links' ? (
              loading ? (
                <ActivityIndicator
                  color={colors.primary}
                  style={{ marginVertical: 24 }}
                />
              ) : !items || items.length === 0 ? (
                <Text style={styles.empty}>Пока нет ссылок</Text>
              ) : (
                <ScrollView style={{ maxHeight: 320 }}>
                  {items.map((m) => (
                    <Pressable
                      key={m.id}
                      style={styles.row}
                      onPress={() => {
                        onClose();
                        onJumpToMessage?.(m.id);
                      }}
                    >
                      <Ionicons
                        name="link-outline"
                        size={22}
                        color={colors.primary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle} numberOfLines={2}>
                          {m.text}
                        </Text>
                        <Text style={styles.rowMeta}>
                          {formatPreviewTime(m.createdAt)} · @{m.authorUsername}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={preview !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <Pressable style={styles.lightbox} onPress={() => setPreview(null)}>
          {preview ? (
            <Image
              source={{ uri: preview.url }}
              style={styles.lightboxImg}
              resizeMode="contain"
            />
          ) : null}
          <Text style={styles.lightboxCaption}>{preview?.name ?? ''}</Text>
        </Pressable>
      </Modal>
    </>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 18,
    },
    card: {
      width: '100%',
      maxWidth: 460,
      maxHeight: '86%',
      backgroundColor: colors.bgWhite,
      borderRadius: 20,
      padding: 18,
      gap: 12,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatar: {
      width: 50,
      height: 50,
      borderRadius: 25,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImg: { width: 50, height: 50, borderRadius: 25 },
    avatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
    title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
    subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
    tabs: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    tab: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 16,
      backgroundColor: colors.primaryBg,
    },
    tabActive: { backgroundColor: colors.primary },
    tabText: { fontSize: 12, fontWeight: '600', color: colors.primary },
    tabTextActive: { color: '#fff' },
    setting: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderColor,
    },
    settingActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryBg,
    },
    settingText: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    switchText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
    },
    hint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
    error: { fontSize: 13, color: colors.danger },
    empty: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 24,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tile: {
      width: '31.5%',
      aspectRatio: 1,
      borderRadius: 10,
      overflow: 'hidden',
      backgroundColor: colors.primaryBg,
    },
    tileImg: { width: '100%', height: '100%' },
    videoTile: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#1f2937',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 9,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderColor,
    },
    rowTitle: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    rowMeta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
    lightbox: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.94)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    lightboxImg: { width: '100%', height: '80%' },
    lightboxCaption: { color: '#e5e7eb', fontSize: 12, marginTop: 12 },
  });
