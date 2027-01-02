import { requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { findSharedProvider, visitSharedProvider } from '@/lib/share/service';

// The provider of a share link (R34): the app opens /p/<slug>, asks this route for the provider, then
// shows the public page of that provider. Any logged-in user. Answers 200 { providerId }, or 404 when
// the link is wrong or the provider is not listed. See docs/api-contract.md, "Share link".
export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const { slug } = await context.params;
  const found = await findSharedProvider(slug);
  if (found === null) return linkNotFound();
  return authJson(found, 200);
}

// The app opens a link: the same answer as GET, and the visit of a client is counted once per provider
// (the "clients venus par votre lien" of the card). Answers 200 { providerId, counted }, or 404.
export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const { slug } = await context.params;
  const visit = await visitSharedProvider(slug, auth.user);
  if (visit === null) return linkNotFound();
  return authJson(visit, 200);
}

function linkNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'This link does not exist.' } }, 404);
}
