import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onPickMedia: () => void;
  onPickFile: () => void;
}

/** Нижняя панель «Прикрепить»: фото/видео из галереи или любой файл. */
export function AttachmentSheet({ visible, onClose, onPickMedia, onPickFile }: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Прикрепить</Text>

          <Pressable
            onPress={onPickMedia}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <View style={[styles.iconCircle, { backgroundColor: colors.primaryBg }]}>
              <Ionicons name="images-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>Фото или видео</Text>
              <Text style={styles.rowHint}>Выбрать из галереи устройства</Text>
            </View>
          </Pressable>

          <Pressable
            onPress={onPickFile}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <View style={[styles.iconCircle, { backgroundColor: colors.primaryBg }]}>
              <Ionicons name="document-attach-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>Файл</Text>
              <Text style={styles.rowHint}>Музыка, документы, архивы и другое</Text>
            </View>
          </Pressable>

          <Pressable onPress={onClose} style={styles.cancel}>
            <Text style={styles.cancelText}>Отмена</Text>
          </Pressable>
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
      paddingTop: 16,
      paddingBottom: 28,
      borderTopWidth: 1,
      borderColor: colors.borderColor,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 10,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 6,
      borderRadius: 14,
    },
    rowPressed: { backgroundColor: colors.primaryBg },
    iconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBody: { flex: 1, minWidth: 0 },
    rowTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
    rowHint: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
    cancel: {
      marginTop: 8,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: colors.primaryBg,
      alignItems: 'center',
    },
    cancelText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  });
