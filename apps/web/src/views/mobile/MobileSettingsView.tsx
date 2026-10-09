import { SettingsContent } from '../../components/SettingsContent';

interface Props {
  onBack: () => void;
}

export function MobileSettingsView({ onBack }: Props) {
  return (
    <>
      <div className="mobile-chat-header">
        <button
          type="button"
          className="mobile-back"
          onClick={onBack}
          aria-label="Назад"
        >
          <i className="fas fa-chevron-left" />
        </button>
        <div className="mobile-chat-header-info" style={{ flex: 1 }}>
          <div className="name">Настройки</div>
          <div className="status">Уведомления, приватность</div>
        </div>
      </div>
      <div className="mobile-content">
        <SettingsContent />
      </div>
    </>
  );
}