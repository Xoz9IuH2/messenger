import { ProfileContent } from '../components/ProfileContent';

interface Props {
  onOpenSettings: () => void;
}

export function ProfileView({ onOpenSettings }: Props) {
  return (
    <>
      <div className="content-header">
        <h2>Профиль</h2>
        <p>Ваш аккаунт</p>
      </div>
      <div className="content-body">
        <ProfileContent onOpenSettings={onOpenSettings} />
      </div>
    </>
  );
}