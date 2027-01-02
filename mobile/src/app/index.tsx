import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import { firstScreen, useWelcomeSeen } from '@/lib/welcome';

// The first screen: the tabs of the user's role when somebody is logged in (client: home, provider:
// requests). When nobody is, the welcome slides the very first time, and the login ("Bon retour") every
// time after. The root layout guards the groups, this only chooses where to start.
export default function Index() {
  const { user } = useAuth();
  const seen = useWelcomeSeen(user === null);

  if (user !== null) return <Redirect href={homeHref(user)} />;
  // The phone is being read for the welcome flag: a few milliseconds.
  if (seen === null) return null;
  return <Redirect href={firstScreen(seen)} />;
}
