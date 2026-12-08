import { useState } from 'react';
import { RoomType, type Room } from '@messenger/shared';
import { useChats } from '../lib/chats-context';
import { toInitials } from '../lib/format';

interface Props {
  open: boolean;
  /** Сообщение, которое пересылаем; null — диалог закрыт. */
  messageId: string | null;
  currentRoomId: string;
  onClose: () => void;
  onForward: (messageId: string, toRoomId: string) => Promise<void>;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/** Выбор чата для пересылки. Текущий чат из списка исключён. */
export function ForwardDialog({
  open,
  messageId,
  currentRoomId,
  onClose,
  onForward,
}: Props) {
  const { rooms } = useChats();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open || !messageId) return null;

  const targets = rooms.filter((r) => r.id !== currentRoomId);

  async function pick(roomId: string) {
    if (busyId || !messageId) return;
    setBusyId(roomId);
    setError(null);
    try {
      await onForward(messageId, roomId);
      setBusyId(null);
      onClose();
    } catch (err) {
      setBusyId(null);
      setError(err instanceof Error ? err.message : 'Не удалось переслать');
    }
  }

  return (
    <div className="modal-backdrop" onClick={busyId ? undefined : onClose}>
      <div className="modal-card modal-left" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">Переслать сообщение</h3>
        {targets.length === 0 ? (
          <p className="modal-message">Нет других чатов, куда можно переслать.</p>
        ) : (
          <div className="forward-list">
            {targets.map((room) => {
              const label = roomLabel(room);
              return (
                <button
                  key={room.id}
                  type="button"
                  className="forward-row"
                  disabled={busyId !== null}
                  onClick={() => void pick(room.id)}
                >
                  <span className="forward-avatar">{toInitials(label)}</span>
                  <span className="forward-name">{label}</span>
                  {busyId === room.id ? (
                    <i className="fas fa-spinner fa-spin" />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
        {error ? <div className="banner error">{error}</div> : null}
        <div className="modal-actions">
          <button
            type="button"
            className="modal-btn modal-btn-cancel"
            onClick={onClose}
            disabled={busyId !== null}
          >
            Отмена
          </button>
        </div>
      </div>
    </div>
  );
}
