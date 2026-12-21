import { useEffect, useState } from 'react';
import { RoomType, type Room } from '@messenger/shared';
import { useChats } from '../lib/chats-context';
import { toInitials } from '../lib/format';
import { attachmentUrl } from '../lib/api';

interface Props {
  open: boolean;
  /** Сообщения, которые пересылаем; пустой список — диалог закрыт. */
  messageIds: string[];
  currentRoomId: string;
  onClose: () => void;
  onForward: (messageId: string, toRoomId: string, caption?: string) => Promise<void>;
}

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/** Выбор чата для пересылки. Текущий чат из списка исключён. */
export function ForwardDialog({
  open,
  messageIds,
  currentRoomId,
  onClose,
  onForward,
}: Props) {
  const { rooms } = useChats();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [caption, setCaption] = useState('');

  // Каждый новый вызов диалога начинается с пустой подписи и без ошибок.
  useEffect(() => {
    if (open) {
      setCaption('');
      setError(null);
    }
  }, [open, messageIds.length]);

  if (!open || messageIds.length === 0) return null;

  const targets = rooms.filter((r) => r.id !== currentRoomId);

  async function pick(roomId: string) {
    if (busyId || messageIds.length === 0) return;
    setBusyId(roomId);
    setError(null);
    try {
      for (const id of messageIds) {
        await onForward(id, roomId, caption.trim() || undefined);
      }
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
        <h3 className="modal-title">
          {messageIds.length > 1
            ? `Переслать сообщений: ${messageIds.length}`
            : 'Переслать сообщение'}
        </h3>
        <label className="forward-caption">
          <span>Подпись (необязательно)</span>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Добавить комментарий к пересылке…"
            rows={2}
            maxLength={4000}
            disabled={busyId !== null}
          />
        </label>
        {targets.length === 0 ? (
          <p className="modal-message">Нет других чатов, куда можно переслать.</p>
        ) : (
          <div className="forward-list">
            {targets.map((room) => {
              const label = roomLabel(room);
              const avatar = room.peer?.avatarUrl
                ? attachmentUrl(room.peer.avatarUrl)
                : null;
              return (
                <button
                  key={room.id}
                  type="button"
                  className="forward-row"
                  disabled={busyId !== null}
                  onClick={() => void pick(room.id)}
                >
                  <span className="forward-avatar">
                    {avatar ? (
                      <img src={avatar} alt="" className="avatar-img" />
                    ) : (
                      toInitials(label)
                    )}
                  </span>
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
