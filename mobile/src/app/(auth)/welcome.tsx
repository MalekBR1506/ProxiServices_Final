import { useEffect } from 'react';

import { WelcomeSlides } from '@/components/auth/WelcomeSlides';
import { Screen } from '@/components/ui';
import { markWelcomeSeen } from '@/lib/welcome';

// First launch only (lib/welcome.ts): the logo and 3 slides. The app remembers at once that it was
// shown, so the next launch opens the login ("Bon retour").
export default function WelcomeScreen() {
  useEffect(() => {
    void markWelcomeSeen();
  }, []);

  return (
    <Screen scroll={false}>
      <WelcomeSlides />
    </Screen>
  );
}
