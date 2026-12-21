import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { STICKER_PACKS, stickerImage, type StickerDef } from '../lib/stickers';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onPick: (sticker: StickerDef) => void;
}

/** Нижняя панель выбора стикеров из актуального пака. */
export function StickerPickerModal({ visible, onClose, onPick }: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const visiblePacks = STICKER_PACKS.filter((p) => !p.id.endsWith('-legacy') && p.id !== 'aurora');
  const pack = (visiblePacks[0] ?? STICKER_PACKS[0]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.head}>
            <View>
              <Text style={styles.title}>{pack ? `Стикеры · ${pack.name}` : 'Стикеры'}</Text>
              {pack ? <Text style={styles.meta}>v{pack.version} · {pack.stickers.length} шт.</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityLabel="Закрыть стикеры">
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
            {(pack?.stickers ?? []).map((sticker) => {
              const source = stickerImage(sticker.id);
              return (
                <Pressable
                  key={sticker.id}
                  onPress={() => onPick(sticker)}
                  style={({ pressed }) => [styles.cell, pressed && styles.cellPressed]}
                  accessibilityLabel={sticker.name}
                >
                  {source ? (
                    <Image source={source} style={styles.image} resizeMode="contain" />
                  ) : (
                    <Text style={styles.missing}>{sticker.name}</Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={styles.hint}>Нажмите на стикер, чтобы отправить его в сообщение</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const stylesFor = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.35)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.bgWhite,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 28,
      maxHeight: '72%',
      borderTopWidth: 1,
      borderColor: colors.borderColor,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    title: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    meta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
    close: { padding: 4 },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 8,
      paddingBottom: 4,
    },
    cell: {
      width: '23%',
      aspectRatio: 1,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 4,
    },
    cellPressed: { backgroundColor: colors.primaryBg },
    image: { width: '100%', height: '100%' },
    missing: { fontSize: 10, color: colors.textMuted, textAlign: 'center' },
    hint: {
      marginTop: 10,
      fontSize: 11,
      color: colors.textMuted,
      textAlign: 'center',
    },
  });
