import { Redirect } from 'expo-router';

import { MyReviews } from '@/components/reviews/MyReviews';
import { homeHref } from '@/lib/auth-routes';
import { useAuth } from '@/lib/auth';

// "Mes avis": the reviews about a provider, where they can answer them. It lives in (app)/ like every
// screen that is not a tab, so the role is checked here: only a provider stays.
export default function MyReviewsScreen() {
  const { user } = useAuth();
  if (user?.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <MyReviews />;
}
