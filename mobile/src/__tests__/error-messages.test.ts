import {
  CRASH_MESSAGE,
  CRASH_TITLE,
  DEFAULT_ERROR_MESSAGE,
  ERROR_MESSAGES,
  ERROR_TITLE,
  errorMessage,
  isNetworkError,
} from '@/lib/error-messages';

describe('errorMessage: the French text of an API error code', () => {
  it('NETWORK_ERROR: the server could not be reached', () => {
    expect(errorMessage('NETWORK_ERROR')).toBe(
      'Impossible de joindre le serveur. Vérifiez votre connexion.',
    );
  });

  it('RATE_LIMITED: too many requests', () => {
    expect(errorMessage('RATE_LIMITED')).toBe('Trop de demandes, réessayez dans un instant.');
  });

  it.each([
    'INTERNAL_ERROR',
    'INVALID_RESPONSE',
    'NO_API_URL',
    'FORBIDDEN',
    'UNAUTHENTICATED',
    'VALIDATION_ERROR',
    'SOMETHING_NEW',
    'network_error',
    '',
  ])('%p has no text of its own: the generic message', (code) => {
    expect(errorMessage(code)).toBe('Une erreur est survenue.');
  });

  it('is the generic message when there is no code at all', () => {
    expect(errorMessage(undefined)).toBe(DEFAULT_ERROR_MESSAGE);
  });

  it.each(['toString', 'constructor', 'hasOwnProperty', '__proto__', 'valueOf'])(
    'a code that is a property of every object (%s) is not a text: the generic message',
    (code) => {
      expect(errorMessage(code)).toBe(DEFAULT_ERROR_MESSAGE);
    },
  );

  it('always gives a non-empty text, never the English message of the server', () => {
    for (const code of [...Object.keys(ERROR_MESSAGES), 'X']) {
      expect(errorMessage(code).length).toBeGreaterThan(0);
      expect(errorMessage(code)).not.toMatch(/[Tt]he server|Something went wrong/);
    }
  });

  it('keeps every text in one place: the table has exactly the two codes with a text', () => {
    expect(Object.keys(ERROR_MESSAGES)).toEqual(['NETWORK_ERROR', 'RATE_LIMITED']);
  });
});

describe('isNetworkError', () => {
  it('is true only for NETWORK_ERROR (it gets its own icon)', () => {
    expect(isNetworkError('NETWORK_ERROR')).toBe(true);
    expect(isNetworkError('RATE_LIMITED')).toBe(false);
    expect(isNetworkError('INTERNAL_ERROR')).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
  });
});

describe('the title of an error state', () => {
  it('is short and in French', () => {
    expect(ERROR_TITLE).toBe('Chargement impossible');
  });
});

describe('crash screen texts', () => {
  it('are the texts of the task', () => {
    expect(CRASH_TITLE).toBe('Un problème est survenu');
    expect(CRASH_MESSAGE).toBe("Réessayez, ou revenez à l'accueil.");
  });
});
