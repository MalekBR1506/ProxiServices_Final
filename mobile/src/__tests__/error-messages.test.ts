import {
  crashMessage,
  crashTitle,
  defaultErrorMessage,
  errorMessage,
  errorTitle,
  isNetworkError,
  SERVER_ERROR_CODES,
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

  it.each(['INVALID_RESPONSE', 'NO_API_URL', 'SOMETHING_NEW', 'network_error', ''])(
    '%p has no text of its own: the generic message',
    (code) => {
      expect(errorMessage(code)).toBe('Une erreur est survenue.');
    },
  );

  it('is the generic message when there is no code at all', () => {
    expect(errorMessage(undefined)).toBe(defaultErrorMessage());
  });

  it.each(['toString', 'constructor', 'hasOwnProperty', '__proto__', 'valueOf'])(
    'a code that is a property of every object (%s) is not a text: the generic message',
    (code) => {
      expect(errorMessage(code)).toBe(defaultErrorMessage());
    },
  );

  it('always gives a non-empty text, never the English message of the server', () => {
    for (const code of ['NETWORK_ERROR', 'RATE_LIMITED', 'X']) {
      expect(errorMessage(code).length).toBeGreaterThan(0);
      expect(errorMessage(code)).not.toMatch(/[Tt]he server|Something went wrong/);
    }
  });

  it('NETWORK_ERROR, RATE_LIMITED and every code of the server have a text of their own', () => {
    // INTERNAL_ERROR is the generic text on purpose: there is nothing more to say about a crash.
    for (const code of ['NETWORK_ERROR', 'RATE_LIMITED', ...SERVER_ERROR_CODES]) {
      if (code === 'INTERNAL_ERROR') continue;
      expect(errorMessage(code)).not.toBe(defaultErrorMessage());
    }
    expect(errorMessage('INTERNAL_ERROR')).toBe(defaultErrorMessage());
    expect(errorMessage('X')).toBe(defaultErrorMessage());
  });
});
