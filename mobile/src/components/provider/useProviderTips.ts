import { useApiGet } from '@/lib/useApi';
import { PROVIDER_TIPS_PATH, knownTips, type ProviderTips } from '@/lib/provider-tips';

// GET /api/provider/tips: the tips and the welcome checklist of the logged-in provider. The tips and the
// checklist are a bonus: an error only hides the cards (`tips` stays null), it never blocks the screen.
export function useProviderTips() {
  const { data, loading, error, refresh } = useApiGet<ProviderTips>(PROVIDER_TIPS_PATH);
  const tips = data ? { ...data, tips: knownTips(data.tips) } : null;
  return { tips, loading, error, refresh };
}
