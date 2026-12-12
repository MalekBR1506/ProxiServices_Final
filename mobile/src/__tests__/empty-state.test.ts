import { emptyStateLabel, hasEmptyAction } from '@/lib/empty-state';

describe('hasEmptyAction', () => {
  const act = () => undefined;

  it('shows the button only with a label and an action', () => {
    expect(hasEmptyAction('Chercher un artisan', act)).toBe(true);
  });

  it('hides it when the label or the action is missing', () => {
    expect(hasEmptyAction(undefined, act)).toBe(false);
    expect(hasEmptyAction('Chercher un artisan', undefined)).toBe(false);
    expect(hasEmptyAction(undefined, undefined)).toBe(false);
  });

  it('hides it for an empty or blank label', () => {
    expect(hasEmptyAction('', act)).toBe(false);
    expect(hasEmptyAction('   ', act)).toBe(false);
  });
});

describe('emptyStateLabel', () => {
  it('reads the title alone when there is no message', () => {
    expect(emptyStateLabel('Aucune réservation')).toBe('Aucune réservation');
    expect(emptyStateLabel('Aucune réservation', '')).toBe('Aucune réservation');
    expect(emptyStateLabel('Aucune réservation', '  ')).toBe('Aucune réservation');
  });

  it('reads the title, then the message', () => {
    expect(emptyStateLabel('Aucun résultat', 'Essayez un autre mot.')).toBe(
      'Aucun résultat. Essayez un autre mot.',
    );
  });
});
