import { api } from '@/lib/api';
import type { AppLocale } from '@/lib/locale';

// Tells the server the language of the app (PATCH /api/me/language), so the emails it sends to this
// user, like the one for a new booking request, are written in it. A failure is not shown: the
// server keeps the last language it knows, and the app tries again at the next start.

export const LANGUAGE_PATH = '/api/me/language';

export async function syncLanguage(locale: AppLocale): Promise<boolean> {
  try {
    await api.patch(LANGUAGE_PATH, { language: locale });
    return true;
  } catch {
    return false;
  }
}
