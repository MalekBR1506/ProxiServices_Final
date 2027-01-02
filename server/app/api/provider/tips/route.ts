import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { profileNotFound } from '@/lib/providers/responses';
import { loadProviderNumbers } from '@/lib/provider-tips/load';
import { computeChecklist, computeTips } from '@/lib/provider-tips/rules';

// Provider route: up to 3 tips (codes, the most important first) from the provider's own numbers, and the
// welcome checklist with its percentage. The app writes the sentences. Answers 200 { tips, checklist }.
// See docs/api-contract.md, "Provider tips".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const numbers = await loadProviderNumbers(auth.user.id);
  if (numbers === null) return profileNotFound();

  return authJson({ tips: computeTips(numbers), checklist: computeChecklist(numbers) }, 200);
}
