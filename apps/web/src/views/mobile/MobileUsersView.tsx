import { useEffect, useMemo, useState } from 'react';
import {
  Limits,
  RoomType,
  roomPreviewText,
  type Room,
  type UserPreview,
} from '@messenger/shared';
import { useAuth } from '../../lib/auth-context';
import { useChats } from '../../lib/chats-context';
import { apiRequest } from '../../lib/api';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAccountContacts } from '../../hooks/useAccountContacts';
import { formatPreviewTime, stripAt, toInitials } from '../../lib/format';

type SearchState =
  | { kind: 'idle' }
  | { kind: 'typing' }
  | { kind: 'loading' }
  | { kind: 'found'; user: UserPreview }
  | { kind: 'not_found' }
  | { kind: 'self' }
  | { kind: 'error'; message: string };

export function MobileUsersView() {
  const { user } = useAuth();
  const { rooms, setActiveRoom, reload } = useChats();
  const {
    contacts: accountContacts,
    supported: contactsSupported,
  } = useAccountContacts();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const cleaned = useMemo(() => stripAt(query), [query]);
  const myUsers = useMemo(
    () => rooms.filter((r) => r.type === RoomType.Private && r.peer),
    [rooms],
  );

  useEffect(() => {
    if (cleaned.length === 0) {
      setState({ kind: 'idle' });
      return;
    }
    if (cleaned.length < Limits.searchMinQuery) {
      setState({ kind: 'typing' });
      return;
    }
    if (cleaned.toLowerCase() === user.username.toLowerCase()) {
      setState({ kind: 'self' });
      return;
    }
    setState({ kind: 'typing' });

    let cancelled = false;
    const timer = setTimeout(async () => {
      setState({ kind: 'loading' });
      try {
        const users = await apiRequest<UserPreview[]>(
          `/users?q=${encodeURIComponent(cleaned)}`,
        );
        if (cancelled) return;
        if (users.length === 0) setState({ kind: 'not_found' });
        else setState({ kind: 'found', user: users[0] });
      } catch (err) {
        if (cancelled) return;
        setState({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Ошибка поиска',
        });
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleaned, user.username]);

  async function startChat(username: string) {
    setCreating(true);
    setCreateError(null);
    try {
      const room = await apiRequest<Room>('/rooms/direct', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
      await reload(room.id);
      setActiveRoom(room);
      setQuery('');
      setState({ kind: 'idle' });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Не удалось открыть личку',
      );
    } finally {
      setCreating(false);
    }
  }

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
        err instanceof Error ? err.message : 'Не удалось удалить пользователя',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="mobile-header">
        <div>
          <h1>Пользователи</h1>
          <p>Найдите собеседника по @username</p>
        </div>
      </div>

      <div className="mobile-content">
        <div className="mobile-search">
          <i className="fas fa-search" />
          <input
            placeholder="Поиск по @username..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>

        {state.kind === 'loading' ? (
          <div className="empty">Поиск…</div>
        ) : state.kind === 'not_found' ? (
          <div className="empty">Пользователь не найден</div>
        ) : state.kind === 'self' ? (
          <div className="empty">Нельзя написать самому себе 🙃</div>
        ) : state.kind === 'error' ? (
          <div className="banner error">{state.message}</div>
        ) : state.kind === 'found' ? (
          <div
            className="mobile-row"
            onClick={() => void startChat(state.user.username)}
            role="button"
            tabIndex={0}
          >
            <div className="mobile-avatar">
              {toInitials(state.user.username)}
            </div>
            <div className="mobile-row-body">
              <div className="mobile-row-title">
                <span className="name">@{state.user.username}</span>
              </div>
              <div className="mobile-row-preview">Нажмите, чтобы написать</div>
            </div>
            <i
              className="fas fa-comment-dots"
              style={{ color: 'var(--primary)', fontSize: 18 }}
            />
          </div>
        ) : null}

        {creating ? <div className="empty">Создание чата…</div> : null}
        {createError ? (
          <div className="banner error">{createError}</div>
        ) : null}

        {contactsSupported ? (
          <>
            <div className="mobile-section-title">ИЗ КОНТАКТОВ</div>
            {accountContacts.length === 0 ? (
              <div className="empty">
                Пока никого. Импортируйте телефонную книгу в мобильном
                приложении — контакты появятся здесь.
              </div>
            ) : (
              accountContacts.map((contact) => (
                <div
                  key={contact.id}
                  className="mobile-row"
                  onClick={() => void startChat(contact.username)}
                  role="button"
                  tabIndex={0}
                >
                  <div className="mobile-avatar">
                    {toInitials(contact.username)}
                  </div>
                  <div className="mobile-row-body">
                    <div className="mobile-row-title">
                      <span className="name">@{contact.username}</span>
                    </div>
                    <div className="mobile-row-preview">
                      Нажмите, чтобы написать
                    </div>
                  </div>
                  <i
                    className="fas fa-comment-dots"
                    style={{ color: 'var(--primary)', fontSize: 18 }}
                  />
                </div>
              ))
            )}
          </>
        ) : null}

        <div className="mobile-section-title">МОИ ПОЛЬЗОВАТЕЛИ</div>

        {myUsers.length === 0 ? (
          <div className="empty">
            Пока ни с кем не переписывались. Найдите пользователя выше.
          </div>
        ) : (
          myUsers.map((room) => {
            const username = room.peer?.username ?? '';
            return (
              <div
                key={room.id}
                className="mobile-row"
                onClick={() => setActiveRoom(room)}
                role="button"
                tabIndex={0}
              >
                <div className="mobile-avatar">{toInitials(username)}</div>
                <div className="mobile-row-body">
                  <div className="mobile-row-title">
                    <span className="name">@{username}</span>
                    <span className="time">
                      {formatPreviewTime(room.lastMessage?.createdAt)}
                    </span>
                  </div>
                  <div className="mobile-row-preview">
                    {roomPreviewText(room)}
                  </div>
                </div>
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
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Удалить пользователя?"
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