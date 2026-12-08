import { useMemo, useState } from 'react';
import { RoomType, type Room } from '@messenger/shared';
import { useChats } from '../../lib/chats-context';
import { usePresence } from '../../lib/presence-context';
import { apiRequest } from '../../lib/api';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { formatPreviewTime, toInitials } from '../../lib/format';

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  return room.peer?.username ?? 'Личка';
}

export function MobileChatsView() {
  const { rooms, setActiveRoom, reload, loading, error } = useChats();
  const { isOnline } = usePresence();
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  async function retry() {
    setRetrying(true);
    try {
      await reload();
    } finally {
      setRetrying(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => {
      const label = roomLabel(r).toLowerCase();
      const preview = (r.lastMessage?.text ?? '').toLowerCase();
      return label.includes(q) || preview.includes(q);
    });
  }, [rooms, query]);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiRequest<void>(`/rooms/${pendingDelete.id}`, {
        method: 'DELETE',
      });
      setPendingDelete(null);
      await reload();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Не удалось удалить чат',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="mobile-header">
        <div>
          <h1>Чаты</h1>
          <p>{rooms.length} диалогов</p>
        </div>
      </div>

      <div className="mobile-content">
        <div className="mobile-search">
          <i className="fas fa-search" />
          <input
            placeholder="Поиск..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {error ? (
          <div className="banner error">
            <span>{error}</span>
            <button
              type="button"
              className="banner-retry"
              onClick={() => void retry()}
              disabled={retrying}
            >
              {retrying ? 'Повтор…' : 'Повторить'}
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="empty">Загрузка…</div>
        ) : filtered.length === 0 ? (
          <div className="empty">Ничего не найдено</div>
        ) : (
          filtered.map((room) => {
            const isGeneral = room.type === RoomType.General;
            const label = roomLabel(room);
            const peerOnline =
              !isGeneral && isOnline(room.id, room.peer?.id);
            return (
              <div
                key={room.id}
                className="mobile-row"
                onClick={() => setActiveRoom(room)}
                role="button"
                tabIndex={0}
              >
                <div className="mobile-avatar">
                  {toInitials(label)}
                  {peerOnline ? <span className="presence-dot" /> : null}
                </div>
                <div className="mobile-row-body">
                  <div className="mobile-row-title">
                    <span className="name">{label}</span>
                    <span className="time">
                      {formatPreviewTime(room.lastMessage?.createdAt)}
                    </span>
                  </div>
                  <div className="mobile-row-preview">
                    {room.lastMessage?.text ?? 'Нет сообщений'}
                  </div>
                </div>
                {room.unreadCount > 0 ? (
                  <span className="unread-badge">
                    {room.unreadCount > 99 ? '99+' : room.unreadCount}
                  </span>
                ) : null}
                {!isGeneral ? (
                  <button
                    type="button"
                    className="mobile-row-delete"
                    title="Удалить"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteError(null);
                      setPendingDelete(room);
                    }}
                  >
                    <i className="fas fa-times" />
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Удалить чат?"
        message={
          pendingDelete
            ? `Переписка с @${pendingDelete.peer?.username ?? 'пользователем'} будет удалена у обоих участников.`
            : ''
        }
        confirmLabel="Удалить"
        cancelLabel="Отмена"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (deleting) return;
          setPendingDelete(null);
          setDeleteError(null);
        }}
      />

      {deleteError ? (
        <div className="banner error">{deleteError}</div>
      ) : null}
    </>
  );
}