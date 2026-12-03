import { useRouter } from 'expo-router';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { DevAuthPanel } from '@/components/auth/DevAuthPanel';
import { Button } from '@/components/ui';

export default function ProfileScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen title="Profil">
      {/* Developer shortcuts: not in production builds. */}
      {__DEV__ ? (
        <>
          <DevAuthPanel />
          <Button label="UI kit (dev)" variant="secondary" onPress={() => router.push('/ui-kit')} />
        </>
      ) : null}
    </PlaceholderScreen>
  );
}
