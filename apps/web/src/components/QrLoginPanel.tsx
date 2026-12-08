import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  QR_LOGIN_DEEP_LINK_PREFIX,
  type QrLoginStartResponse,
  type QrLoginStatusResponse,
  type User,
} from '@messenger/shared';
import { apiRequest } from '../lib/api';
import { saveSession } from '../lib/session';

interface QrLoginPanelProps {
  onAuthed: (token: string, user: User) => void;
  /** Вернуться к обычному входу по логину/паролю. */
  onUsePassword: () => void;
}

/** Как часто опрашиваем статус, мс. */
const POLL_INTERVAL_MS = 2_000;

/**
 * Вход по QR-коду: браузер показывает код, телефон (уже залогиненный в
 * приложении) сканирует его и подтверждает вход. Секрет от QR остаётся только
 * в памяти браузера — перехвативший картинку токен не получит.
 */
export function QrLoginPanel({ onAuthed, onUsePassword }: QrLoginPanelProps) {
  const [start, setStart] = useState<QrLoginStartResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);

  // Секрет и таймеры держим в refs: их не должно пересоздавать при рендере.
  const pollRef = useRef<number | null>(null);
  const expireRef = useRef<number | null>(null);

  const stopTimers = useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (expireRef.current !== null) {
      window.clearTimeout(expireRef.current);
      expireRef.current = null;
    }
  }, []);

  const create = useCallback(async () => {
    stopTimers();
    setLoading(true);
    setError(null);
    setExpired(false);
    try {
      const data = await apiRequest<QrLoginStartResponse>('/auth/qr/create', {
        method: 'POST',
      });
      setStart(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать QR-код');
    } finally {
      setLoading(false);
    }
  }, [stopTimers]);

  useEffect(() => {
    void create();
    return stopTimers;
  }, [create, stopTimers]);

  // Опрос статуса и таймер истечения включаем, когда есть код.
  useEffect(() => {
    if (!start) return;

    const expiresAtMs = new Date(start.expiresAt).getTime();

    expireRef.current = window.setTimeout(() => {
      setExpired(true);
      stopTimers();
    }, Math.max(0, expiresAtMs - Date.now()));

    pollRef.current = window.setInterval(async () => {
      try {
        const res = await apiRequest<QrLoginStatusResponse>(
          `/auth/qr/status?code=${encodeURIComponent(start.code)}&secret=${encodeURIComponent(start.secret)}`,
        );
        if (res.status === 'confirmed') {
          stopTimers();
          saveSession(res.accessToken, res.user);
          onAuthed(res.accessToken, res.user);
        } else if (res.status === 'expired') {
          setExpired(true);
          stopTimers();
        }
      } catch {
        // Разовый сетевой сбой не роняем — следующий тик повторит.
      }
    }, POLL_INTERVAL_MS);

    return stopTimers;
  }, [start, onAuthed, stopTimers]);

  return (
    <div className="qr-panel">
      <h1>Вход по QR-коду</h1>
      <p>
        Откройте Aurora на телефоне → «Профиль» → «Войти на другом устройстве»
        и наведите камеру на код.
      </p>

      <div className="qr-frame">
        {loading ? (
          <div className="qr-placeholder">Готовим код…</div>
        ) : start ? (
          <>
            <QRCodeSVG
              value={`${QR_LOGIN_DEEP_LINK_PREFIX}${start.code}`}
              size={208}
              level="M"
            />
            {expired ? (
              <div className="qr-overlay">
                <span>Код истёк</span>
                <button type="button" className="qr-refresh" onClick={() => void create()}>
                  Обновить
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="qr-placeholder">Не удалось создать код</div>
        )}
      </div>

      {error ? <div className="banner error">{error}</div> : null}
      {!expired && start ? (
        <p className="auth-hint">Ждём подтверждения с телефона…</p>
      ) : null}

      <button type="button" className="auth-btn qr-secondary" onClick={onUsePassword}>
        Войти по паролю
      </button>
    </div>
  );
}
