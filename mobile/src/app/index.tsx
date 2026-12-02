import { Redirect } from 'expo-router';

// The role redirect comes with the auth (M7). For now, open the client tabs.
// To look at another group, change the href: '/requests' (provider), '/overview' (admin), '/login' (auth).
export default function Index() {
  return <Redirect href="/home" />;
}
