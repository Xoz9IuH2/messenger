import { FormEvent, useState } from 'react';
import { Limits, type Room } from '@messenger/shared';
import { apiRequest } from '../lib/api';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (room: Room) => void;
}

/**
 * Разбирает строку с именами в список username: режем по пробелам/запятым,
 * убираем `@`, приводим к нижнему регистру и схлопываем дубликаты.
 * Сервер и так всё это делает, но так мы показываем честное число участников.
 */
export function parseUsernames(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((part) => part.trim().replace(/^@+/, '').toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function CreateGroupDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [members, setMembers] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const usernames = parseUsernames(members);
  const canSubmit = name.trim().length > 0 && !creating;

  function close() {
    if (creating) return;
    setName('');
    setMembers('');
    setError(null);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setCreating(true);
    setError(null);
    try {
      const room = await apiRequest<Room>('/rooms/group', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          memberUsernames: usernames,
        }),
      });
      setName('');
      setMembers('');
      onCreated(room);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось создать группу',
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-card modal-left" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">Новая группа</h3>
        <p className="modal-message">
          Дайте группе название и, если хотите, сразу добавьте участников.
        </p>

        <form className="modal-form" onSubmit={submit}>
          <label className="modal-label" htmlFor="group-name">
            Название
          </label>
          <input
            id="group-name"
            value={name}
            maxLength={Limits.groupNameMax}
            placeholder="Например, Друзья"
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />

          <label className="modal-label" htmlFor="group-members">
            Участники (через пробел или запятую)
          </label>
          <input
            id="group-members"
            value={members}
            placeholder="@bob @dave"
            onChange={(e) => setMembers(e.target.value)}
            autoComplete="off"
          />
          <span className="modal-hint">
            {usernames.length > 0
              ? `Будет добавлено: ${usernames.length}`
              : 'Можно оставить пустым и добавить позже'}
          </span>

          {error ? <div className="banner error">{error}</div> : null}

          <div className="modal-actions">
            <button
              type="button"
              className="modal-btn modal-btn-cancel"
              onClick={close}
              disabled={creating}
            >
              Отмена
            </button>
            <button
              type="submit"
              className="modal-btn modal-btn-confirm"
              disabled={!canSubmit}
            >
              {creating ? '…' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
