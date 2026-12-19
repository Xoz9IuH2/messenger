import { useState } from 'react';
import { Icon } from '../components/Icon';

interface MessengerPageProps {
  url: string;
}

export function MessengerPage({ url }: MessengerPageProps) {
  const [nonce, setNonce] = useState(0);
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="iframe-app">
      <div className="iframe-bar">
        <span className="iframe-url">{url.replace(/^https?:\/\//, '')}</span>
        <div className="iframe-actions">
          <button
            type="button"
            className="icon-button tiny"
            title="Перезагрузить"
            onClick={() => {
              setLoaded(false);
              setNonce((value) => value + 1);
            }}
          >
            <Icon name="refresh" size={16} />
          </button>
          <a
            className="icon-button tiny"
            href={url}
            target="_blank"
            rel="noreferrer"
            title="Открыть в новой вкладке"
          >
            <Icon name="external" size={16} />
          </a>
        </div>
      </div>

      <div className="iframe-wrap">
        {!loaded ? (
          <div className="iframe-loader">
            <span className="spinner" />
            <p>Загружаем Мессенджер…</p>
            <small className="muted">Если приложение не открылось, запустите его командой pnpm dev:web</small>
          </div>
        ) : null}
        <iframe
          key={nonce}
          src={url}
          title="Aurora Messenger"
          className="iframe"
          onLoad={() => setLoaded(true)}
          allow="clipboard-write; microphone; camera"
        />
      </div>
    </div>
  );
}
