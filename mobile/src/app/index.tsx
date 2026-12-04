import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';

// The first screen: the login when nobody is logged in, otherwise the tabs of the user's role
// (client: home, provider: requests). The root layout guards the groups, this only chooses where to start.
export default function Index() {
  const { user } = useAuth();
  return <Redirect href={homeHref(user)} />;
}
