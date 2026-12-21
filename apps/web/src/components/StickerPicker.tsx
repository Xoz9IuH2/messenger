import { useState } from 'react';
import { STICKER_PACKS, type StickerDef } from '@messenger/shared';
import { stickerImageUrl } from '../lib/stickers';

interface Props {
  variant: 'desktop' | 'mobile';
  onPick: (sticker: StickerDef) => void;
  onClose: () => void;
}

/** Панель выбора стикера: показывает актуальный пак; старые паки скрыты, но рендерятся в истории. */
export function StickerPicker({ variant, onPick, onClose }: Props) {
  const visiblePacks = STICKER_PACKS.filter((p) => !p.id.endsWith('-legacy') && p.id !== 'aurora');
  const packs = visiblePacks.length > 0 ? visiblePacks : STICKER_PACKS;
  const [packId, setPackId] = useState(packs[0]?.id ?? '');
  const pack = packs.find((item) => item.id === packId) ?? packs[0];
  if (!pack) return null;

  return (
    <>
      <div className="sticker-backdrop" onClick={onClose} />
      <div className={`sticker-panel ${variant}`} role="dialog" aria-label="Стикеры">
        <div className="sticker-panel-head">
          <div>
            <div className="sticker-pack-tabs">
              {packs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`sticker-pack-tab${item.id === pack.id ? ' active' : ''}`}
                  onClick={() => setPackId(item.id)}
                  title={item.name}
                >
                  {item.name}
                </button>
              ))}
            </div>
            <div className="sticker-pack-meta">v{pack.version} · {pack.stickers.length} шт.</div>
          </div>
          <button
            type="button"
            className="sticker-panel-close"
            onClick={onClose}
            aria-label="Закрыть стикеры"
            title="Закрыть"
          >
            <i className="fas fa-times" />
          </button>
        </div>
        <div className="sticker-grid">
          {pack.stickers.map((sticker) => {
            const url = stickerImageUrl(sticker.id);
            return (
              <button
                key={sticker.id}
                type="button"
                className="sticker-cell"
                title={sticker.name}
                aria-label={sticker.name}
                onClick={() => onPick(sticker)}
              >
                {url ? (
                  <img src={url} alt={sticker.name} loading="lazy" />
                ) : (
                  <span className="sticker-missing">{sticker.name}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="sticker-panel-hint">{pack.description}</div>
      </div>
    </>
  );
}
