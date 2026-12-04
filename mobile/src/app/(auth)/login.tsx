import { DevAuthPanel } from '@/components/auth/DevAuthPanel';
import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';

export default function LoginScreen() {
  return (
    <PlaceholderScreen title="Connexion" withTabBar={false}>
      {/* Developer shortcuts (demo sign in): not in production builds. */}
      <DevAuthPanel />
    </PlaceholderScreen>
  );
}
