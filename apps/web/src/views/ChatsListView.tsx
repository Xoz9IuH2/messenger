import { useMemo, useState } from 'react';
import { RoomType, roomPreviewText, type Room } from '@messenger/shared';
import { useChats } from '../lib/chats-context';
import { usePresence } from '../lib/presence-context';
import { apiRequest, attachmentUrl } from '../lib/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CreateGroupDialog } from '../components/CreateGroupDialog';
import { MessageSearchView } from '../components/MessageSearchView';
import { formatPreviewTime, toInitials } from '../lib/format';

function roomLabel(room: Room): string {
  if (room.type === RoomType.General) return room.name ?? 'general';
  if (room.type === RoomType.Group) return room.name ?? 'Группа';
  return room.peer?.username ?? 'Личка';
}

/** Текст подтверждения удаления: у лички и группы он разный. */
function deleteMessage(room: Room): string {
  if (room.type === RoomType.Group) {
    return `Группа «${room.name ?? 'без названия'}» будет удалена у всех участников.`;
  }
  return `Переписка с @${room.peer?.username ?? 'пользователем'} будет удалена у обоих участников.`;
}

export function ChatsListView() {
  const { rooms, activeRoom, setActiveRoom, reload, loading, error } = useChats();
  const { isOnline } = usePresence();
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [searchMode, setSearchMode] = useState(false);

  async function retry() {
    setRetrying(true);
    try {
      await reload();
    } finally {
      setRetrying(false);
    }
  }

  async function onGroupCreated(room: Room) {
    setGroupOpen(false);
    await reload(room.id);
    setActiveRoom(room);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => {
      const label = roomLabel(r).toLowerCase();
      const preview = roomPreviewText(r).toLowerCase();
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
      // Активный чат сбросится/сменится через reload.
      await reload();
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Не удалось удалить чат',
      );
    } finally {
      setDeleting(false);
    }
  }

  if (searchMode) {
    return (
      <MessageSearchView
        rooms={rooms}
        variant="desktop"
        onOpenRoom={(room, messageId) => {
          setActiveRoom(room, messageId ?? null);
          setSearchMode(false);
        }}
        onClose={() => setSearchMode(false)}
      />
    );
  }

  return (
    <>
      <div className="content-header">
        <div className="content-header-top">
          <div>
            <h2>Чаты</h2>
            <p>{rooms.length} диалогов</p>
          </div>
          <div className="content-header-buttons">
            <button
              type="button"
              className="new-group-btn"
              title="Поиск по сообщениям"
              aria-label="Поиск по сообщениям"
              onClick={() => setSearchMode(true)}
            >
              <i className="fas fa-search" />
            </button>
            <button
              type="button"
              className="new-group-btn"
              onClick={() => setGroupOpen(true)}
            >
              <i className="fas fa-users" />
              <span>Группа</span>
            </button>
          </div>
        </div>
        <div className="search-input">
          <i className="fas fa-search" />
          <input
            placeholder="Поиск по чатам..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="content-body">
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
            const isActive = activeRoom?.id === room.id;
            const label = roomLabel(room);
            const peerOnline =
              !isGeneral && isOnline(room.id, room.peer?.id);
            return (
              <div
                key={room.id}
                className={`list-row ${isActive ? 'active' : ''}`}
                onClick={() => setActiveRoom(room)}
                role="button"
                tabIndex={0}
              >
                <div className="list-avatar">
                  {room.peer?.avatarUrl ? (
                    <img
                      src={attachmentUrl(room.peer.avatarUrl)}
                      alt=""
                      className="avatar-img"
                    />
                  ) : (
                    toInitials(label)
                  )}
                  {peerOnline ? <span className="presence-dot" /> : null}
                </div>
                <div className="list-info">
                  <h4>
                    <span className="name">
                      {room.pinned ? (
                        <i
                          className="fas fa-thumbtack list-flag"
                          title="Закреплён"
                        />
                      ) : null}
                      {label}
                    </span>
                    <span className="time">
                      {room.muted ? (
                        <i
                          className="fas fa-bell-slash list-flag"
                          title="Уведомления отключены"
                        />
                      ) : null}
                      {formatPreviewTime(room.lastMessage?.createdAt)}
                    </span>
                  </h4>
                  <p>{roomPreviewText(room)}</p>
                </div>
                {room.unreadCount > 0 ? (
                  <span className="unread-badge">
                    {room.unreadCount > 99 ? '99+' : room.unreadCount}
                  </span>
                ) : null}
                {room.type === RoomType.Private ? (
                  <button
                    type="button"
                    className="list-delete"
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
        message={pendingDelete ? deleteMessage(pendingDelete) : ''}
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

      <CreateGroupDialog
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        onCreated={(room) => void onGroupCreated(room)}
      />

      {deleteError ? (
        <div className="banner error">{deleteError}</div>
      ) : null}
    </>
  );
}