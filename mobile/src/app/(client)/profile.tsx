import { useRouter } from 'expo-router';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { Button } from '@/components/ui';

export default function ProfileScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen title="Profil">
      {/* Developer shortcut to the UI kit preview: not in production builds. */}
      {__DEV__ ? (
        <Button label="UI kit (dev)" variant="secondary" onPress={() => router.push('/ui-kit')} />
      ) : null}
    </PlaceholderScreen>
  );
}
