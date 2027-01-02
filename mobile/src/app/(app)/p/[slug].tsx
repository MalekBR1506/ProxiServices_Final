import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { providerPath } from '@/components/provider/share';
import {
  readSharedProviderId,
  sharedProviderPath,
  shareLinkTexts,
} from '@/components/provider/share-link';
import { EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAppLocale } from '@/lib/locale';

type State = 'loading' | 'notFound' | 'error';

// /p/<slug> (task R34): where the share link of a provider opens the app. It tells the server about the
// visit (POST /api/share/{slug}: a client is counted once per provider) and gets the provider back, then
// replaces itself with the public page of that provider, so "Retour" from the page does not come back
// here. A wrong link says so; a failed request can be tried again.
export default function SharedLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const texts = shareLinkTexts(useAppLocale());
  const [state, setState] = useState<State>(slug === '' ? 'notFound' : 'loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (slug === '') return;
    const controller = new AbortController();
    api
      .post<unknown>(sharedProviderPath(slug), undefined, { signal: controller.signal })
      .then((body) => {
        const providerId = readSharedProviderId(body);
        if (providerId === null) setState('notFound');
        else router.replace(providerPath(providerId));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(error instanceof ApiError && error.code === 'NOT_FOUND' ? 'notFound' : 'error');
      });
    return () => controller.abort();
  }, [slug, attempt, router]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const retry = () => {
    setState('loading');
    setAttempt((count) => count + 1);
  };

  let body;
  if (state === 'notFound') {
    body = (
      <EmptyState icon="link" title={texts.notFound} actionLabel={texts.back} onAction={goBack} />
    );
  } else if (state === 'error') {
    body = <ErrorState message={texts.openFailed} onRetry={retry} retryLabel={texts.retry} />;
  } else {
    body = <LoadingState label={texts.opening} />;
  }

  return <Screen testID="shared-link-screen">{body}</Screen>;
}
