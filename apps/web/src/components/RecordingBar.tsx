import { formatDuration } from '../lib/format';

interface Props {
  elapsedMs: number;
  variant: 'desktop' | 'mobile';
  onCancel: () => void;
  onSend: () => void;
}

/** Полоса активной записи голосового в композере. */
export function RecordingBar({ elapsedMs, variant, onCancel, onSend }: Props) {
  return (
    <div className={`recording-bar ${variant}`}>
      <span className="recording-dot" aria-hidden="true" />
      <span className="recording-time">{formatDuration(elapsedMs)}</span>
      <span className="recording-hint">Запись голосового…</span>
      <button
        type="button"
        className="recording-btn cancel"
        onClick={onCancel}
        title="Отменить запись"
        aria-label="Отменить запись"
      >
        <i className="fas fa-trash" />
      </button>
      <button
        type="button"
        className="recording-btn send"
        onClick={onSend}
        title="Отправить голосовое"
        aria-label="Отправить голосовое"
      >
        <i className="fas fa-paper-plane" />
      </button>
    </div>
  );
}
