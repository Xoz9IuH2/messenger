import { FormEvent, useEffect, useState } from 'react';
import { Limits, type Room, type RoomMember } from '@messenger/shared';
import { useAuth } from '../lib/auth-context';
import { apiRequest, attachmentUrl } from '../lib/api';
import { ConfirmDialog } from './ConfirmDialog';
import { toInitials } from '../lib/format';

interface Props {
  open: boolean;
  room: Room;
  onClose: () => void;
  /** Состав или название изменились — просим родителя перечитать список. */
  onChanged: () => void;
  /** Чат исчез для меня (вышел или удалён) — родитель должен его закрыть. */
  onLeft: () => void;
}

type PendingAction =
  | { kind: 'leave' }
  | { kind: 'delete' }
  | { kind: 'kick'; member: RoomMember }
  | null;

/** Карточка группового чата: участники, переименование, добавление и выход. */
export function GroupInfoDialog({
  open,
  room,
  onClose,
  onChanged,
  onLeft,
}: Props) {
  const { user } = useAuth();
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editName, setEditName] = useState(room.name ?? '');
  const [addUsername, setAddUsername] = useState('');
  const [pending, setPending] = useState<PendingAction>(null);

  useEffect(() => {
    if (!open) return;
    setEditName(room.name ?? '');
    setAddUsername('');
    setError(null);
    let cancelled = false;
    setLoading(true);
    apiRequest<RoomMember[]>(`/rooms/${room.id}/members`)
      .then((list) => {
        if (!cancelled) setMembers(list);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : 'Не удалось загрузить участников',
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, room.id, room.name]);

  if (!open) return null;

  const isGroup = room.type === 'group';
  const isOwner = members.some(
    (m) => m.userId === user.id && m.role === 'owner',
  );
  const canRename = isOwner && editName.trim().length > 0 && editName.trim() !== room.name;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить действие');
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    if (!canRename || busy) return;
    void run(async () => {
      await apiRequest<Room>(`/rooms/${room.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName.trim() }),
      });
      onChanged();
    });
  }

  function add(event: FormEvent) {
    event.preventDefault();
    const username = addUsername.trim().replace(/^@+/, '').toLowerCase();
    if (!username || busy) return;
    void run(async () => {
      const member = await apiRequest<RoomMember>(`/rooms/${room.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
      setMembers((prev) =>
        prev.some((m) => m.userId === member.userId)
          ? prev
          : [...prev, member],
      );
      setAddUsername('');
      onChanged();
    });
  }

  function confirmPending() {
    if (!pending) return;
    if (pending.kind === 'leave') {
      void run(async () => {
        await apiRequest<void>(`/rooms/${room.id}/members/${user.id}`, {
          method: 'DELETE',
        });
        onChanged();
        onLeft();
      });
    } else if (pending.kind === 'delete') {
      void run(async () => {
        await apiRequest<void>(`/rooms/${room.id}`, { method: 'DELETE' });
        onChanged();
        onLeft();
      });
    } else {
      const target = pending.member;
      void run(async () => {
        await apiRequest<void>(
          `/rooms/${room.id}/members/${target.userId}`,
          { method: 'DELETE' },
        );
        setMembers((prev) => prev.filter((m) => m.userId !== target.userId));
        onChanged();
      });
    }
  }

  return (
    <>
      <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
        <div
          className="modal-card modal-left"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="modal-title">
            {isGroup ? isOwner ? 'Управление группой' : 'Группа' : 'Чат'}
          </h3>

          {isOwner && isGroup ? (
            <form className="modal-form" onSubmit={rename}>
              <label className="modal-label" htmlFor="group-rename">
                Название
              </label>
              <div className="modal-inline">
                <input
                  id="group-rename"
                  value={editName}
                  maxLength={Limits.groupNameMax}
                  onChange={(e) => setEditName(e.target.value)}
                />
                <button
                  type="submit"
                  className="modal-btn modal-btn-confirm modal-btn-compact"
                  disabled={!canRename || busy}
                >
                  Ок
                </button>
              </div>
            </form>
          ) : (
            <p className="modal-message">{room.name}</p>
          )}

          <div className="member-list">
            <div className="section-title">
              УЧАСТНИКИ{members.length > 0 ? ` · ${members.length}` : ''}
            </div>
            {loading ? (
              <div className="empty">Загрузка…</div>
            ) : (
              members.map((m) => (
                <div key={m.userId} className="member-row">
                  <div className="member-avatar">
                    {m.avatarUrl ? (
                      <img
                        src={attachmentUrl(m.avatarUrl)}
                        alt=""
                        className="avatar-img"
                      />
                    ) : (
                      toInitials(m.username)
                    )}
                  </div>
                  <div className="member-info">
                    <span className="member-name">
                      @{m.username}
                      {m.userId === user.id ? ' · это вы' : ''}
                    </span>
                    {m.role === 'owner' ? (
                      <span className="member-role">владелец</span>
                    ) : null}
                  </div>
                  {isOwner && m.role !== 'owner' ? (
                    <button
                      type="button"
                      className="member-remove"
                      title="Убрать из группы"
                      disabled={busy}
                      onClick={() => setPending({ kind: 'kick', member: m })}
                    >
                      <i className="fas fa-user-minus" />
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {isOwner && isGroup ? (
            <form className="modal-form" onSubmit={add}>
              <label className="modal-label" htmlFor="group-add">
                Добавить участника
              </label>
              <div className="modal-inline">
                <input
                  id="group-add"
                  value={addUsername}
                  placeholder="@username"
                  autoComplete="off"
                  onChange={(e) => setAddUsername(e.target.value)}
                />
                <button
                  type="submit"
                  className="modal-btn modal-btn-confirm modal-btn-compact"
                  disabled={!addUsername.trim() || busy}
                >
                  Добавить
                </button>
              </div>
            </form>
          ) : null}

          {error ? <div className="banner error">{error}</div> : null}

          <div className="modal-actions">
            {isGroup && isOwner ? (
              <button
                type="button"
                className="modal-btn modal-btn-destructive"
                disabled={busy}
                onClick={() => setPending({ kind: 'delete' })}
              >
                Удалить группу
              </button>
            ) : isGroup ? (
              <button
                type="button"
                className="modal-btn modal-btn-destructive"
                disabled={busy}
                onClick={() => setPending({ kind: 'leave' })}
              >
                Выйти из группы
              </button>
            ) : null}
            <button
              type="button"
              className="modal-btn modal-btn-cancel"
              onClick={onClose}
              disabled={busy}
            >
              Закрыть
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pending !== null}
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
        confirmLabel={
          pending?.kind === 'kick' ? 'Убрать' : 'Подтвердить'
        }
        cancelLabel="Отмена"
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
