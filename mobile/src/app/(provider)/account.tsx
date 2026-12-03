import { DevAuthPanel } from '@/components/auth/DevAuthPanel';
import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';

export default function AccountScreen() {
  return (
    <PlaceholderScreen title="Profil">
      {/* Developer shortcuts (sign out...): not in production builds. */}
      <DevAuthPanel />
    </PlaceholderScreen>
  );
}
