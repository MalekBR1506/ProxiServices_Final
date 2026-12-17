import type { ProviderStrings } from './strings';

// What the share sheet gets: the name of the provider and the link, in one message (the message is what
// every app receives, on iOS and Android), and the name as the title (Android only).
export function shareContent(
  provider: Readonly<{ name: string }>,
  url: string,
  strings: ProviderStrings,
): { message: string; title: string } {
  return { message: strings.shareMessage(provider.name, url), title: provider.name };
}

// The deep link of the screen. For now it is the Expo link (`exp://<ip>:8081/--/provider/<id>` in Expo
// Go, `proxiservice://provider/<id>` in a build); a public web link comes later. The id is encoded so a
// strange id can not change the path.
export function providerPath(id: string): string {
  return `/provider/${encodeURIComponent(id)}`;
}

type ShareFn = (content: { message: string; title: string }) => Promise<{ action: string }>;

// Opens the share sheet. Closing it without sharing is a normal answer, not an error:
//  - 'shared':    the person shared it (or the platform did not say)
//  - 'dismissed': the sheet was closed (iOS answers "dismissedAction"; it never throws for that)
//  - 'failed':    the sheet could not open, or the platform threw: the screen shows a short message
export async function shareProvider(
  share: ShareFn,
  content: { message: string; title: string },
): Promise<'shared' | 'dismissed' | 'failed'> {
  try {
    const result = await share(content);
    return result.action === 'dismissedAction' ? 'dismissed' : 'shared';
  } catch {
    return 'failed';
  }
}
