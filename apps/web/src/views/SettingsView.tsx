import { SettingsContent } from '../components/SettingsContent';

export function SettingsView() {
  return (
    <>
      <div className="content-header">
        <h2>Настройки</h2>
        <p>Уведомления, приватность, оформление</p>
      </div>
      <div className="content-body">
        <SettingsContent />
      </div>
    </>
  );
}