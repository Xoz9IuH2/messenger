import { useEffect, useRef, useState } from 'react';
import { useLayout } from '../lib/layout-context';
import type { LayoutPreference } from '../hooks/useIsDesktop';

interface Option {
  id: LayoutPreference;
  icon: string;
  label: string;
  hint: string;
}

const OPTIONS: Option[] = [
  {
    id: 'auto',
    icon: 'fa-magic',
    label: 'Авто',
    hint: 'По размеру экрана',
  },
  {
    id: 'desktop',
    icon: 'fa-desktop',
    label: 'ПК',
    hint: 'Всегда десктопный',
  },
  {
    id: 'mobile',
    icon: 'fa-mobile-alt',
    label: 'Мобильная',
    hint: 'Всегда одна колонка',
  },
];

export function LayoutPicker() {
  const { preference, setPreference } = useLayout();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const current = OPTIONS.find((o) => o.id === preference) ?? OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="layout-picker" ref={rootRef}>
      <button
        type="button"
        className="layout-picker-trigger"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="layout-picker-icon">
          <i className={`fas ${current.icon}`} />
        </span>
        <span className="layout-picker-text">
          <span className="label">Версия интерфейса</span>
          <span className="hint">
            {current.label} — {current.hint}
          </span>
        </span>
        <i
          className={`fas fa-chevron-${open ? 'up' : 'down'} layout-picker-chev`}
        />
      </button>

      {open ? (
        <div className="layout-picker-menu">
          {OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`layout-picker-option ${
                o.id === preference ? 'active' : ''
              }`}
              onClick={() => {
                setPreference(o.id);
                setOpen(false);
              }}
            >
              <span className="layout-picker-icon">
                <i className={`fas ${o.icon}`} />
              </span>
              <span className="layout-picker-text">
                <span className="label">{o.label}</span>
                <span className="hint">{o.hint}</span>
              </span>
              {o.id === preference ? (
                <i className="fas fa-check layout-picker-check" />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}