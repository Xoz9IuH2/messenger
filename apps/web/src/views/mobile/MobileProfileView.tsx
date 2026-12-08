import { ProfileContent } from '../../components/ProfileContent';

interface Props {
  onOpenSettings: () => void;
}

export function MobileProfileView({ onOpenSettings }: Props) {
  return (
    <>
      <div className="mobile-header">
        <div>
          <h1>Профиль</h1>
          <p>Ваш аккаунт</p>
        </div>
      </div>
      <div className="mobile-content">
        <ProfileContent onOpenSettings={onOpenSettings} />
      </div>
    </>
  );
}