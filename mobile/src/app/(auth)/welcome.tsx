import { WelcomeSlides } from '@/components/auth/WelcomeSlides';
import { Screen } from '@/components/ui';

// First launch only (lib/welcome.ts): the logo and 3 slides. The app remembers that it was seen when the
// person picks "J'ai déjà un compte" or "Créer un compte" (in WelcomeSlides), not when the slides open:
// somebody who closes the app on the first slide sees the rest next time.
export default function WelcomeScreen() {
  return (
    <Screen scroll={false} contentStyle={{ flex: 1 }}>
      <WelcomeSlides />
    </Screen>
  );
}
