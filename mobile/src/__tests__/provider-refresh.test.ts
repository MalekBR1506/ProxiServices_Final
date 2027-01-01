import {
  afterBackgroundFailure,
  afterRefreshFailure,
  canRefresh,
  refreshNotice,
  refreshStrings,
  showsTopAddButton,
} from '@/components/provider/refresh';

// Pull to refresh on the profile and the services: what stays on screen when the reload fails.

describe('afterRefreshFailure', () => {
  it('keeps what is on screen and gives a notice', () => {
    const ready = { status: 'ready' as const, services: [1, 2] };
    const outcome = afterRefreshFailure(ready, 'Pas de connexion internet');
    expect(outcome.state).toBe(ready);
    expect(outcome.notice).toBe('Pas de connexion internet');
  });

  it('updates the message of the error screen, with no notice', () => {
    const outcome = afterRefreshFailure({ status: 'error' as const, message: 'old' }, 'new');
    expect(outcome.state).toEqual({ status: 'error', message: 'new' });
    expect(outcome.notice).toBeNull();
  });

  it('changes nothing while the first load runs', () => {
    const loading = { status: 'loading' as const };
    const outcome = afterRefreshFailure(loading, 'x');
    expect(outcome.state).toBe(loading);
    expect(outcome.notice).toBeNull();
  });
});

describe('refresh rules', () => {
  it('takes a pull unless the first load or another reload is running', () => {
    expect(canRefresh('ready', false)).toBe(true);
    expect(canRefresh('error', false)).toBe(true);
    expect(canRefresh('loading', false)).toBe(false);
    expect(canRefresh('ready', true)).toBe(false);
  });

  it('shows the add button above the list only when there are services', () => {
    expect(showsTopAddButton('ready', 2)).toBe(true);
    expect(showsTopAddButton('ready', 0)).toBe(false);
    expect(showsTopAddButton('loading', 0)).toBe(false);
    expect(showsTopAddButton('error', 0)).toBe(false);
  });

  it('writes the notice: what failed, then why', () => {
    expect(refreshNotice(refreshStrings.servicesFailed, 'Pas de connexion internet')).toBe(
      "La liste n'a pas pu être actualisée. Pas de connexion internet",
    );
  });

  it('has the texts of the empty state of the services', () => {
    expect(refreshStrings.emptyServicesTitle).toBe('Aucun service pour le moment');
    expect(refreshStrings.emptyServicesAction).toBe('Ajouter un service');
  });
});

describe('afterBackgroundFailure', () => {
  it('keeps the data that is on screen when a reload by itself fails', () => {
    const ready = { status: 'ready' as const, data: [1] };
    expect(afterBackgroundFailure(ready, 'Hors ligne')).toBe(ready);
  });

  it('shows the error when nothing is on screen yet', () => {
    expect(afterBackgroundFailure({ status: 'loading' as const }, 'Hors ligne')).toEqual({
      status: 'error',
      message: 'Hors ligne',
    });
    expect(
      afterBackgroundFailure({ status: 'error' as const, message: 'Ancien' }, 'Nouveau'),
    ).toEqual({ status: 'error', message: 'Nouveau' });
  });
});
