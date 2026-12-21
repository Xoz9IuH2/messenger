import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type NativeTouchEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { VideoView, useVideoPlayer } from 'expo-video';
import type { Attachment } from '@messenger/shared';
import { attachmentUrl } from '../lib/api';
import { formatDuration, formatSize } from '../lib/format';
import { stickerImage } from '../lib/stickers';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

interface ReactionView {
  emoji: string;
  count: number;
  mine: boolean;
}

interface Props {
  text: string;
  time: string;
  outgoing: boolean;
  authorUsername?: string;
  /** Снимок сообщения, на которое отвечают. */
  replyTo?: {
    id?: string;
    authorUsername: string;
    text: string;
    attachmentKind?: string | null;
    attachmentMime?: string | null;
    attachmentName?: string | null;
    stickerId?: string | null;
  } | null;
  /** true — сообщение меняли, показываем пометку. */
  edited?: boolean;
  /** Показано оптимистично, ждём подтверждения сервером. */
  pending?: boolean;
  /** Отправка не удалась — тап повторяет. */
  failed?: boolean;
  /** Статус доставки/прочтения для исходящих. */
  deliveredAt?: string | null;
  readAt?: string | null;
  /** Вложение: фото, видео, аудио, файл или голосовое. */
  attachment?: Attachment | null;
  /** id стикера из реестра. */
  stickerId?: string | null;
  /** Реакции. */
  reactions?: ReactionView[];
  /** Переслано от. */
  forwardedFrom?: string | null;
  onRetry?: () => void;
  onLongPress?: () => void;
  /** Тап по «пилюле» реакции переключает её. */
  onToggleReaction?: (emoji: string) => void;
  /** Перейти к исходному сообщению цитаты. */
  onJumpToReply?: (id: string) => void;
  /** Режим множественного выбора сообщений. */
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  /** Подсветка сообщения после перехода из цитаты/поиска. */
  highlighted?: boolean;
}

export function MessageBubble({
  text,
  time,
  outgoing,
  authorUsername,
  replyTo,
  edited,
  pending,
  failed,
  deliveredAt,
  readAt,
  attachment,
  stickerId,
  reactions,
  forwardedFrom,
  onRetry,
  onLongPress,
  onToggleReaction,
  onJumpToReply,
  selectionMode,
  selected,
  onToggleSelect,
  highlighted,
}: Props) {
  const styles = useStyles(stylesFor);
  const showAuthor = !outgoing && !!authorUsername;
  const stickerSource = stickerId ? stickerImage(stickerId) : undefined;
  // Стикер без текста и вложений рисуем без фона «облачка».
  const stickerOnly = !!stickerId && !text && !attachment;

  // Подпись цитаты: для медиа/голосовых/стикеров показываем понятный текст
  // и иконку, а не пустую строку.
  const replyMime = replyTo?.attachmentMime ?? '';
  const replyKind = replyTo?.attachmentKind ?? null;
  const replyIsVoice = replyKind === 'voice';
  const replyIsImage = replyMime.startsWith('image/');
  const replyIsVideo = replyMime.startsWith('video/');
  const replyIsAudio = replyMime.startsWith('audio/');
  const replySticker = replyTo?.stickerId
    ? stickerImage(replyTo.stickerId)
    : undefined;
  const replyIcon:
    | keyof typeof Ionicons.glyphMap
    | null = replyIsVoice
    ? 'mic'
    : replyIsImage
      ? 'image'
      : replyIsVideo
        ? 'videocam'
        : replyIsAudio
          ? 'musical-notes'
          : null;
  const replyCaption = !replyTo
    ? ''
    : replyIsVoice
      ? 'Голосовое сообщение'
      : replyIsImage
        ? replyTo.attachmentName
          ? `Фото · ${replyTo.attachmentName}`
          : 'Фото'
        : replyIsVideo
          ? replyTo.attachmentName
            ? `Видео · ${replyTo.attachmentName}`
            : 'Видео'
          : replyIsAudio
            ? 'Аудио'
            : replyTo.stickerId
              ? 'Стикер'
              : replyTo.text || 'Сообщение';

  const status = pending ? (
    <Ionicons name="time-outline" size={12} color="#ede9fe" />
  ) : failed ? (
    <Pressable onPress={onRetry} hitSlop={8} style={styles.retry}>
      <Ionicons name="alert-circle" size={14} color="#fecaca" />
      <Text style={styles.retryText}>Повторить</Text>
    </Pressable>
  ) : null;

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      style={[styles.wrap, outgoing ? styles.outWrap : styles.inWrap]}
    >
      {showAuthor && (
        <Text style={styles.author} numberOfLines={1}>
          @{authorUsername}
        </Text>
      )}
      <Pressable
        onLongPress={onLongPress}
        onPress={selectionMode ? onToggleSelect : undefined}
        delayLongPress={350}
      >
        <View
          style={[
            styles.bubble,
            outgoing ? styles.outBubble : styles.inBubble,
            stickerOnly && styles.stickerBubble,
            failed && styles.failedBubble,
            selected && styles.selectedBubble,
            highlighted && styles.highlightedBubble,
          ]}
        >
          {selectionMode ? (
            <View style={styles.selectRow}>
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={selected ? '#7c3aed' : outgoing ? '#ede9fe' : '#8a8a99'}
              />
              <Text
                style={[
                  styles.selectLabel,
                  outgoing ? styles.outText : styles.inText,
                ]}
              >
                {selected ? 'Выбрано' : 'Выбрать'}
              </Text>
            </View>
          ) : null}
          {forwardedFrom ? (
            <Text
              style={[styles.replyText, outgoing ? styles.outTime : styles.inTime]}
              numberOfLines={1}
            >
              ↗ Переслано от @{forwardedFrom}
            </Text>
          ) : null}
          {replyTo ? (
            <Pressable
              onPress={
                !selectionMode && replyTo.id && onJumpToReply
                  ? () => onJumpToReply(replyTo.id!)
                  : undefined
              }
              style={[
                styles.reply,
                outgoing ? styles.replyOut : styles.replyIn,
              ]}
            >
              <Text
                style={[
                  styles.replyAuthor,
                  outgoing ? styles.outText : styles.inText,
                ]}
                numberOfLines={1}
              >
                @{replyTo.authorUsername}
              </Text>
              <View style={styles.replyMediaRow}>
                {replySticker ? (
                  <Image
                    source={replySticker}
                    style={styles.replySticker}
                    resizeMode="contain"
                  />
                ) : replyIcon ? (
                  <View style={styles.replyIcon}>
                    <Ionicons name={replyIcon} size={12} color="#7c3aed" />
                  </View>
                ) : null}
                <Text
                  style={[
                    styles.replyText,
                    outgoing ? styles.outTime : styles.inTime,
                    styles.replyCaption,
                  ]}
                  numberOfLines={1}
                >
                  {replyCaption}
                </Text>
              </View>
            </Pressable>
          ) : null}

          {attachment ? (
            <AttachmentView attachment={attachment} outgoing={outgoing} />
          ) : null}

          {stickerId ? (
            stickerSource ? (
              <Image
                source={stickerSource}
                style={styles.sticker}
                resizeMode="contain"
                accessibilityLabel="Стикер"
              />
            ) : (
              <Text
                style={[styles.replyText, outgoing ? styles.outTime : styles.inTime]}
              >
                Стикер
              </Text>
            )
          ) : null}

          {text ? (
            <Text style={[styles.text, outgoing ? styles.outText : styles.inText]}>
              {text}
            </Text>
          ) : null}

          {reactions && reactions.length > 0 ? (
            <View style={styles.reactions}>
              {reactions.map((r) => (
                <Pressable
                  key={r.emoji}
                  onPress={() => onToggleReaction?.(r.emoji)}
                  hitSlop={4}
                  style={[
                    styles.reactionPill,
                    outgoing ? styles.reactionOut : styles.reactionIn,
                    r.mine &&
                      (outgoing
                        ? styles.reactionOutActive
                        : styles.reactionInActive),
                  ]}
                  accessibilityLabel={`Реакция ${r.emoji}: ${r.count}`}
                  accessibilityState={{ selected: r.mine }}
                >
                  <Text style={styles.reactionEmoji}>{r.emoji}</Text>
                  <Text
                    style={[
                      styles.reactionCount,
                      outgoing ? styles.outText : styles.inText,
                    ]}
                  >
                    {r.count}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.meta}>
            {status}
            {edited ? (
              <Text
                style={[styles.edited, outgoing ? styles.outTime : styles.inTime]}
              >
                изменено
              </Text>
            ) : null}
            <Text
              style={[
                styles.time,
                outgoing ? styles.outTime : styles.inTime,
                outgoing && readAt ? styles.readTick : null,
                stickerOnly ? styles.stickerTime : null,
              ]}
            >
              {time}
              {outgoing && !pending && !failed ? (readAt ? ' ✓✓' : deliveredAt ? ' ✓' : ' ○') : ''}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Вложение: голосовое/аудио, фото, видео или файл. */
function AttachmentView({
  attachment,
  outgoing,
}: {
  attachment: Attachment;
  outgoing: boolean;
}) {
  const mime = attachment.mime ?? '';
  const url = attachmentUrl(attachment.url);

  if (attachment.kind === 'voice') {
    return <AudioBubble attachment={attachment} url={url} outgoing={outgoing} variant="voice" />;
  }
  if (mime.startsWith('image/')) {
    return <ImageAttachment attachment={attachment} url={url} />;
  }
  if (mime.startsWith('video/')) {
    return <VideoBubble attachment={attachment} url={url} />;
  }
  if (mime.startsWith('audio/') || mime === 'application/ogg') {
    return <AudioBubble attachment={attachment} url={url} outgoing={outgoing} variant="audio" />;
  }
  return <FileRow attachment={attachment} url={url} outgoing={outgoing} />;
}

function ImageAttachment({
  attachment,
  url,
}: {
  attachment: Attachment;
  url: string;
}) {
  const styles = useStyles(stylesFor);
  const [open, setOpen] = useState(false);
  const w = attachment.width && attachment.width > 0 ? attachment.width : 4;
  const h = attachment.height && attachment.height > 0 ? attachment.height : 3;
  // Держим пропорции исходника: ограничиваем только максимальные размеры,
  // поэтому фото не сплющивается в жёсткий контейнер.
  const maxWidth = 230;
  const maxHeight = 300;
  let width = maxWidth;
  let height = (width * h) / w;
  if (height > maxHeight) {
    height = maxHeight;
    width = (height * w) / h;
  }

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityLabel={`Открыть фото ${attachment.name}`}>
        <Image
          source={{ uri: url }}
          style={[styles.image, { width, height }]}
          resizeMode="cover"
          accessibilityLabel={attachment.name}
        />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.lightbox} onPress={() => setOpen(false)}>
          <Image source={{ uri: url }} style={styles.lightboxImage} resizeMode="contain" />
          <Text style={styles.lightboxHint}>Нажмите, чтобы закрыть</Text>
        </Pressable>
      </Modal>
    </>
  );
}

function VideoBubble({ attachment, url }: { attachment: Attachment; url: string }) {
  const styles = useStyles(stylesFor);
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
  });
  const w = attachment.width && attachment.width > 0 ? attachment.width : 16;
  const h = attachment.height && attachment.height > 0 ? attachment.height : 9;
  let width = 220;
  let height = (width * h) / w;
  if (height > 260) {
    height = 260;
    width = (height * w) / h;
  }
  height = Math.max(130, height);

  return (
    <View style={[styles.videoWrap, { width, height }]}>
      <VideoView
        player={player}
        style={[styles.video, { width, height }]}
        nativeControls
        contentFit="contain"
        onFirstFrameRender={() => setReady(true)}
      />
      {!ready ? (
        <View style={styles.videoPoster} pointerEvents="none">
          <View style={styles.videoPlayBadge}>
            <Ionicons name="play" size={20} color="#fff" />
          </View>
          <Text style={styles.videoPosterName} numberOfLines={1}>
            {attachment.name}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

let activeAudioPlayer: { pause: () => void; id: string } | null = null;
function pauseOtherPlayer(id: string, pause: () => void) {
  if (activeAudioPlayer && activeAudioPlayer.id !== id) {
    try { activeAudioPlayer.pause(); } catch { /* ignore */ }
  }
  activeAudioPlayer = { id, pause };
}
function clearActivePlayer(id: string) {
  if (activeAudioPlayer?.id === id) activeAudioPlayer = null;
}

function AudioBubble({
  attachment,
  url,
  outgoing,
  variant,
}: {
  attachment: Attachment;
  url: string;
  outgoing: boolean;
  variant: 'voice' | 'audio';
}) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const player = useAudioPlayer(url, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [trackWidth, setTrackWidth] = useState(0);
  const playerIdRef = useRef(`ap-${Math.random().toString(36).slice(2)}`);

  const durationMs =
    attachment.durationMs && attachment.durationMs > 0
      ? attachment.durationMs
      : status.duration > 0
        ? Math.round(status.duration * 1000)
        : 0;
  const currentMs =
    status.currentTime > 0 ? Math.round(status.currentTime * 1000) : 0;
  const progress =
    durationMs > 0 ? Math.min(1, currentMs / durationMs) : 0;
  const tint = outgoing ? '#ffffff' : colors.textPrimary;
  const metaColor = outgoing ? '#ede9fe' : colors.textMuted;
  const label =
    variant === 'voice' ? 'Голосовое сообщение' : attachment.name || 'Аудио';

  useEffect(() => {
    if (status.didJustFinish) {
      void player.seekTo(0).catch(() => {
        // Плеер мог освободиться при размонтировании — ничего не делаем.
      });
      clearActivePlayer(playerIdRef.current);
    }
  }, [status.didJustFinish, player]);

  useEffect(() => {
    if (status.playing) pauseOtherPlayer(playerIdRef.current, () => player.pause());
    else clearActivePlayer(playerIdRef.current);
  }, [status.playing, player]);

  // При уходе из чата/размонтировании останавливаем звук.
  useEffect(() => {
    const id = playerIdRef.current;
    return () => {
      try { player.pause(); } catch { /* ignore */ }
      clearActivePlayer(id);
    };
  }, [player]);

  const toggle = () => {
    if (status.playing) {
      player.pause();
      return;
    }
    pauseOtherPlayer(playerIdRef.current, () => player.pause());
    if (status.didJustFinish) {
      void player.seekTo(0).then(() => player.play()).catch(() => player.play());
      return;
    }
    player.play();
  };

  const seek = (e: NativeSyntheticEvent<NativeTouchEvent>) => {
    if (trackWidth <= 0 || durationMs <= 0) return;
    const x = Math.max(0, Math.min(trackWidth, e.nativeEvent.locationX));
    const targetSeconds = (x / trackWidth) * (durationMs / 1000);
    void player.seekTo(targetSeconds).catch(() => {
      // Игнорируем: поток мог ещё не загрузиться.
    });
  };

  const onTrackLayout = (e: LayoutChangeEvent) => {
    setTrackWidth(e.nativeEvent.layout.width);
  };

  const shownMs = currentMs > 0 || status.playing ? currentMs : durationMs;

  return (
    <View style={styles.audio}>
      <Pressable
        onPress={toggle}
        style={styles.audioPlay}
        accessibilityLabel={status.playing ? 'Пауза' : 'Воспроизвести'}
      >
        <Ionicons
          name={
            status.playing
              ? 'pause'
              : variant === 'voice'
                ? 'mic'
                : 'musical-notes'
          }
          size={17}
          color={tint}
        />
      </Pressable>
      <View style={styles.audioMain}>
        <View style={styles.audioTop}>
          <Text style={[styles.audioName, { color: tint }]} numberOfLines={1}>
            {label}
          </Text>
          {variant === 'audio' ? (
            <Text style={[styles.audioSize, { color: metaColor }]}>
              {formatSize(attachment.size)}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={seek}
          onLayout={onTrackLayout}
          hitSlop={{ top: 10, bottom: 10 }}
          style={[
            styles.audioTrack,
            { backgroundColor: outgoing ? 'rgba(255,255,255,0.32)' : colors.borderColor },
          ]}
          accessibilityLabel="Перемотать"
        >
          <View
            style={[
              styles.audioFill,
              { width: `${Math.round(progress * 100)}%`, backgroundColor: tint },
            ]}
          />
        </Pressable>
        <Text style={[styles.audioTime, { color: metaColor }]}>
          {formatDuration(shownMs)}
          {durationMs > 0 && (currentMs > 0 || status.playing)
            ? ` / ${formatDuration(durationMs)}`
            : ''}
        </Text>
      </View>
    </View>
  );
}

function FileRow({
  attachment,
  url,
  outgoing,
}: {
  attachment: Attachment;
  url: string;
  outgoing: boolean;
}) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const mime = attachment.mime ?? '';
  const icon = mime.includes('pdf')
    ? 'document-text-outline'
    : mime.includes('zip') ||
        mime.includes('rar') ||
        mime.includes('7z') ||
        mime.includes('tar') ||
        mime.includes('gzip')
      ? 'file-tray-full-outline'
      : mime.includes('word') || mime.includes('rtf')
        ? 'document-outline'
        : mime.includes('sheet') || mime.includes('excel')
          ? 'grid-outline'
          : mime.includes('presentation') || mime.includes('powerpoint')
            ? 'easel-outline'
            : mime.startsWith('text/') || mime.includes('json')
              ? 'reader-outline'
              : 'document-attach-outline';
  const tint = outgoing ? '#ffffff' : colors.primary;

  return (
    <Pressable
      onPress={() => {
        void Linking.openURL(url).catch(() => {
          // Ссылку не удалось открыть — оставляем как есть.
        });
      }}
      style={[
        styles.file,
        { backgroundColor: outgoing ? 'rgba(255,255,255,0.18)' : colors.primaryBg },
      ]}
      accessibilityLabel={`Открыть файл ${attachment.name}`}
    >
      <Ionicons name={icon} size={22} color={tint} />
      <View style={styles.fileInfo}>
        <Text
          style={[styles.fileName, outgoing ? styles.outText : styles.inText]}
          numberOfLines={1}
        >
          {attachment.name}
        </Text>
        <Text style={[styles.fileSize, outgoing ? styles.outTime : styles.inTime]}>
          {formatSize(attachment.size)}
        </Text>
      </View>
    </Pressable>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      marginVertical: 4,
      maxWidth: '80%',
    },
    inWrap: { alignSelf: 'flex-start' },
    outWrap: { alignSelf: 'flex-end' },

    author: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.primary,
      marginLeft: 12,
      marginBottom: 2,
    },

    bubble: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 18,
    },
    inBubble: {
      backgroundColor: colors.bgWhite,
      borderWidth: 1,
      borderColor: colors.borderColor,
      borderTopLeftRadius: 4,
    },
    outBubble: {
      backgroundColor: colors.primary,
      borderTopRightRadius: 4,
    },
    failedBubble: {
      backgroundColor: colors.danger,
    },
    stickerBubble: {
      backgroundColor: 'transparent',
      borderWidth: 0,
    },
    stickerTime: { color: colors.textMuted },

    text: { fontSize: 15, lineHeight: 20 },
    inText: { color: colors.textPrimary },
    outText: { color: '#fff' },

    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      marginTop: 4,
    },
    retry: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    retryText: { fontSize: 11, color: '#fecaca', fontWeight: '600' },
    time: { fontSize: 11 },
    inTime: { color: colors.textMuted },
    outTime: { color: '#ede9fe' },
    readTick: { color: '#ffffff', fontWeight: '700' },
    edited: { fontSize: 10, fontStyle: 'italic', opacity: 0.85 },
    reply: {
      borderLeftWidth: 3,
      paddingLeft: 8,
      marginBottom: 6,
      gap: 1,
    },
    replyIn: { borderLeftColor: colors.primary },
    replyOut: { borderLeftColor: 'rgba(255,255,255,0.7)' },
    replyAuthor: { fontSize: 12, fontWeight: '700' },
    replyText: { fontSize: 12 },
    replyMediaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    replyCaption: { flexShrink: 1 },
    replyIcon: {
      width: 20,
      height: 20,
      borderRadius: 6,
      backgroundColor: '#ede9fe',
      alignItems: 'center',
      justifyContent: 'center',
    },
    replySticker: { width: 26, height: 26 },
    selectedBubble: {
      borderWidth: 2,
      borderColor: '#7c3aed',
    },
    highlightedBubble: {
      borderWidth: 2,
      borderColor: '#f59e0b',
      backgroundColor: '#fef3c7',
    },
    selectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 4,
    },
    selectLabel: { fontSize: 12, fontWeight: '600' },

    image: {
      borderRadius: 12,
      marginVertical: 3,
      backgroundColor: colors.bgGray,
    },
    videoWrap: { marginVertical: 3, borderRadius: 12, overflow: 'hidden' },
    video: {
      borderRadius: 12,
      backgroundColor: '#000',
      overflow: 'hidden',
    },
    videoPoster: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.35)',
      borderRadius: 12,
    },
    videoPlayBadge: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: 'center',
      justifyContent: 'center',
      paddingLeft: 3,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    videoPosterName: {
      position: 'absolute',
      left: 10,
      right: 10,
      bottom: 8,
      color: '#fff',
      fontSize: 11,
      textShadowColor: 'rgba(0,0,0,0.7)',
      textShadowRadius: 2,
    },

    sticker: {
      width: 124,
      height: 124,
      marginVertical: 2,
    },

    audio: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minWidth: 200,
      maxWidth: 250,
      marginVertical: 3,
    },
    audioPlay: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(127,127,127,0.2)',
    },
    audioMain: { flex: 1, minWidth: 0, gap: 4 },
    audioTop: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
    },
    audioName: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
    audioSize: { fontSize: 10, flexShrink: 0 },
    audioTrack: {
      height: 4,
      borderRadius: 2,
      overflow: 'hidden',
    },
    audioFill: {
      height: '100%',
      borderRadius: 2,
    },
    audioTime: { fontSize: 10, fontVariant: ['tabular-nums'] },

    file: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 12,
      marginVertical: 3,
      maxWidth: 250,
    },
    fileInfo: { flex: 1, minWidth: 0 },
    fileName: { fontSize: 13, fontWeight: '600' },
    fileSize: { fontSize: 10, marginTop: 1 },
    lightbox: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.95)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    lightboxImage: { width: '100%', height: '85%' },
    lightboxHint: { color: '#d1d5db', marginTop: 12, fontSize: 12 },

    reactions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
      marginTop: 5,
    },
    reactionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 11,
      borderWidth: 1,
    },
    reactionIn: {
      backgroundColor: 'transparent',
      borderColor: colors.borderColor,
    },
    reactionInActive: {
      backgroundColor: colors.primaryBg,
      borderColor: colors.primary,
    },
    reactionOut: {
      backgroundColor: 'rgba(255,255,255,0.16)',
      borderColor: 'rgba(255,255,255,0.3)',
    },
    reactionOutActive: {
      backgroundColor: 'rgba(255,255,255,0.34)',
      borderColor: '#ffffff',
    },
    reactionEmoji: { fontSize: 12 },
    reactionCount: { fontSize: 11, fontWeight: '600' },
  });
