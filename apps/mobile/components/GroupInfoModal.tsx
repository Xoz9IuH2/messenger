import { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Limits, type Room, type RoomMember } from '@messenger/shared';
import { AuthInput } from './AuthInput';
import { ConfirmModal } from './ConfirmModal';
import { apiRequest, attachmentUrl } from '../lib/api';
import { errorMessage } from '../lib/error-message';
import { getToken, getUser } from '../lib/auth-storage';
import { toInitials } from '../lib/format';
import type { ThemeColors } from '../theme/colors';
import { useStyles, useThemeColors } from '../theme/theme';

interface Props {
  visible: boolean;
  room: Room;
  onClose: () => void;
  /** Состав или название изменились — просим родителя перечитать данные. */
  onChanged: () => void;
  /** Чат исчез для меня (вышел или удалён) — родитель уводит из чата. */
  onLeft: () => void;
}

type PendingAction =
  | { kind: 'leave' }
  | { kind: 'delete' }
  | { kind: 'kick'; member: RoomMember }
  | null;

/** Карточка группы на мобильном: участники, переименование, добавление, выход. */
export function GroupInfoModal({
  visible,
  room,
  onClose,
  onChanged,
  onLeft,
}: Props) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const [myId, setMyId] = useState('');
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editName, setEditName] = useState(room.name ?? '');
  const [addUsername, setAddUsername] = useState('');
  const [pending, setPending] = useState<PendingAction>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setEditName(room.name ?? '');
    setAddUsername('');
    setError(null);
    setLoading(true);
    void (async () => {
      try {
        const token = await getToken();
        const me = await getUser<{ id: string }>();
        if (cancelled) return;
        setMyId(me?.id ?? '');
        const list = await apiRequest<RoomMember[]>(
          `/rooms/${room.id}/members`,
          { token },
        );
        if (!cancelled) setMembers(list);
      } catch (e: unknown) {
        if (!cancelled) {
          setError(errorMessage(e, 'Не удалось загрузить участников'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, room.id, room.name]);

  const isGroup = room.type === 'group';
  const isOwner = members.some(
    (m) => m.userId === myId && m.role === 'owner',
  );
  const canRename =
    isOwner && editName.trim().length > 0 && editName.trim() !== room.name;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e: unknown) {
      setError(errorMessage(e, 'Не удалось выполнить действие'));
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const rename = () => {
    if (!canRename || busy) return;
    void run(async () => {
      const token = await getToken();
      await apiRequest<Room>(`/rooms/${room.id}`, {
        method: 'PATCH',
        body: { name: editName.trim() },
        token,
      });
      onChanged();
    });
  };

  const add = () => {
    const username = addUsername.trim().replace(/^@+/, '').toLowerCase();
    if (!username || busy) return;
    void run(async () => {
      const token = await getToken();
      const member = await apiRequest<RoomMember>(
        `/rooms/${room.id}/members`,
        { method: 'POST', body: { username }, token },
      );
      setMembers((prev) =>
        prev.some((m) => m.userId === member.userId)
          ? prev
          : [...prev, member],
      );
      setAddUsername('');
      onChanged();
    });
  };

  const confirmPending = () => {
    if (!pending) return;
    if (pending.kind === 'leave') {
      void run(async () => {
        const token = await getToken();
        await apiRequest<void>(`/rooms/${room.id}/members/${myId}`, {
          method: 'DELETE',
          token,
        });
        onChanged();
        onLeft();
      });
    } else if (pending.kind === 'delete') {
      void run(async () => {
        const token = await getToken();
        await apiRequest<void>(`/rooms/${room.id}`, {
          method: 'DELETE',
          token,
        });
        onChanged();
        onLeft();
      });
    } else {
      const target = pending.member;
      void run(async () => {
        const token = await getToken();
        await apiRequest<void>(
          `/rooms/${room.id}/members/${target.userId}`,
          { method: 'DELETE', token },
        );
        setMembers((prev) => prev.filter((m) => m.userId !== target.userId));
        onChanged();
      });
    }
  };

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
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.centered}
          >
            <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
              <View style={styles.headerRow}>
                <Text style={styles.title}>
                  {isGroup ? (isOwner ? 'Управление группой' : 'Группа') : 'Чат'}
                </Text>
                <Pressable onPress={onClose} hitSlop={10} disabled={busy}>
                  <Ionicons name="close" size={22} color={colors.textMuted} />
                </Pressable>
              </View>

              {isOwner && isGroup ? (
                <View style={styles.inlineRow}>
                  <View style={styles.flex}>
                    <AuthInput
                      icon="pricetag-outline"
                      placeholder="Название"
                      value={editName}
                      maxLength={Limits.groupNameMax}
                      onChangeText={setEditName}
                    />
                  </View>
                  <Pressable
                    onPress={rename}
                    disabled={!canRename || busy}
                    style={[
                      styles.okBtn,
                      (!canRename || busy) && styles.btnDisabled,
                    ]}
                  >
                    <Ionicons name="checkmark" size={20} color="#fff" />
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.groupName}>{room.name}</Text>
              )}

              <Text style={styles.sectionTitle}>
                УЧАСТНИКИ{members.length > 0 ? ` · ${members.length}` : ''}
              </Text>

              {loading ? (
                <ActivityIndicator
                  color={colors.primary}
                  style={{ marginVertical: 16 }}
                />
              ) : (
                <ScrollView style={styles.memberScroll}>
                  {members.map((m) => (
                    <View key={m.userId} style={styles.memberRow}>
                      <View style={styles.memberAvatar}>
                        {m.avatarUrl ? (
                          <Image
                            source={{ uri: attachmentUrl(m.avatarUrl) }}
                            style={styles.memberAvatarImg}
                          />
                        ) : (
                          <Text style={styles.memberAvatarText}>
                            {toInitials(m.username)}
                          </Text>
                        )}
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          @{m.username}
                          {m.userId === myId ? ' · это вы' : ''}
                        </Text>
                        {m.role === 'owner' ? (
                          <Text style={styles.memberRole}>владелец</Text>
                        ) : null}
                      </View>
                      {isOwner && m.role !== 'owner' ? (
                        <Pressable
                          onPress={() =>
                            setPending({ kind: 'kick', member: m })
                          }
                          disabled={busy}
                          hitSlop={8}
                          style={styles.memberRemove}
                        >
                          <Ionicons
                            name="person-remove-outline"
                            size={20}
                            color={colors.danger}
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </ScrollView>
              )}

              {isOwner && isGroup ? (
                <View style={styles.inlineRow}>
                  <View style={styles.flex}>
                    <AuthInput
                      icon="at-outline"
                      placeholder="@username"
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={addUsername}
                      onChangeText={setAddUsername}
                    />
                  </View>
                  <Pressable
                    onPress={add}
                    disabled={!addUsername.trim() || busy}
                    style={[
                      styles.okBtn,
                      (!addUsername.trim() || busy) && styles.btnDisabled,
                    ]}
                  >
                    <Ionicons name="add" size={22} color="#fff" />
                  </Pressable>
                </View>
              ) : null}

              {!!error && <Text style={styles.error}>{error}</Text>}

              <View style={styles.actions}>
                {isGroup && isOwner ? (
                  <Pressable
                    onPress={() => setPending({ kind: 'delete' })}
                    disabled={busy}
                    style={[styles.actionBtn, styles.destructiveBtn]}
                  >
                    <Text style={styles.destructiveText}>Удалить группу</Text>
                  </Pressable>
                ) : isGroup ? (
                  <Pressable
                    onPress={() => setPending({ kind: 'leave' })}
                    disabled={busy}
                    style={[styles.actionBtn, styles.destructiveBtn]}
                  >
                    <Text style={styles.destructiveText}>Выйти из группы</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={onClose}
                  disabled={busy}
                  style={[styles.actionBtn, styles.cancelBtn]}
                >
                  <Text style={styles.cancelText}>Закрыть</Text>
                </Pressable>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      <ConfirmModal
        visible={pending !== null}
        title={
          pending?.kind === 'delete'
            ? 'Удалить группу?'
            : pending?.kind === 'leave'
              ? 'Выйти из группы?'
              : 'Убрать участника?'
        }
        message={
          pending?.kind === 'delete'
            ? 'Группа и вся переписка удалятся у всех участников.'
            : pending?.kind === 'leave'
              ? 'Вы перестанете получать сообщения этой группы.'
              : pending?.kind === 'kick'
                ? `@${pending.member.username} потеряет доступ к группе.`
                : ''
        }
        confirmLabel={pending?.kind === 'kick' ? 'Убрать' : 'Подтвердить'}
        destructive
        loading={busy}
        onConfirm={confirmPending}
        onCancel={() => {
          if (!busy) setPending(null);
        }}
      />
    </>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: colors.bgWhite,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  groupName: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  flex: { flex: 1 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  okBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  memberScroll: { maxHeight: 260 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  memberAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  memberAvatarImg: { width: 36, height: 36, borderRadius: 18 },
  memberAvatarText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  memberName: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  memberRole: { fontSize: 11, color: colors.primary, fontWeight: '600' },
  memberRemove: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: colors.danger, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: { backgroundColor: colors.primaryBg },
  cancelText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  destructiveBtn: { backgroundColor: colors.danger },
  destructiveText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
