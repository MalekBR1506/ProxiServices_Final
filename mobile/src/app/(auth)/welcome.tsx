import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { WelcomeSlides } from '@/components/auth/WelcomeSlides';
import { Screen } from '@/components/ui';
import { markWelcomeSeen } from '@/lib/welcome';

// First launch only (lib/welcome.ts): the logo and 3 slides. The app remembers at once that it was
// shown, so the next launch opens the login ("Bon retour"). Step 2 adds the account choice here.
export default function WelcomeScreen() {
  const router = useRouter();

  useEffect(() => {
    void markWelcomeSeen();
  }, []);

  const done = () => router.replace('/login');

  return (
    <Screen scroll={false}>
      <WelcomeSlides onDone={done} />
    </Screen>
  );
}
