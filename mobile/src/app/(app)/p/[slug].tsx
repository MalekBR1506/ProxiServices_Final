import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { providerPath } from '@/components/provider/share';
import {
  readSharedProviderId,
  sharedProviderPath,
  shareLinkTexts,
} from '@/components/provider/share-link';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useAppLocale } from '@/lib/locale';
import { useApiGet } from '@/lib/useApi';

// /p/<slug> (task R34): where the share link of a provider opens the app. It asks the server which
// provider the link points to (GET /api/share/{slug}) and replaces itself with the public page of that
// provider, so "Retour" from the page does not come back here. A wrong link says so.
export default function SharedLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const texts = shareLinkTexts(useAppLocale());
  const { data, error, refresh } = useApiGet<unknown>(
    slug === '' ? null : sharedProviderPath(slug),
  );
  const providerId = data === null ? null : readSharedProviderId(data);

  useEffect(() => {
    if (providerId !== null) router.replace(providerPath(providerId));
  }, [providerId, router]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  let body;
  if (slug === '' || (data !== null && providerId === null)) {
    body = (
      <EmptyState icon="link" title={texts.notFound} actionLabel={texts.back} onAction={goBack} />
    );
  } else if (error) {
    body = <ErrorState message={texts.openFailed} onRetry={refresh} retryLabel={texts.retry} />;
  } else {
    body = <LoadingState label={texts.opening} />;
  }

  return <Screen testID="shared-link-screen">{body}</Screen>;
}
