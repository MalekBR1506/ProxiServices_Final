import { emptyStateButtons, emptyStateLabel, hasEmptyAction } from '@/lib/empty-state';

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

describe('emptyStateButtons (the main action and the second way out)', () => {
  const widen = () => undefined;
  const clear = () => undefined;
  const shown = (props: Parameters<typeof emptyStateButtons>[0]) =>
    emptyStateButtons(props).map(({ label, variant }) => [label, variant]);

  it('shows the second action as a ghost button under the main one', () => {
    expect(
      shown({
        actionLabel: 'Élargir la zone',
        onAction: widen,
        secondaryActionLabel: 'Réinitialiser les filtres',
        onSecondaryAction: clear,
      }),
    ).toEqual([
      ['Élargir la zone', 'secondary'],
      ['Réinitialiser les filtres', 'ghost'],
    ]);
    expect(
      emptyStateButtons({ secondaryActionLabel: 'Réinitialiser', onSecondaryAction: clear })[0]
        .onPress,
    ).toBe(clear);
  });

  it('shows the second action only when both its label and its action are given', () => {
    expect(shown({ secondaryActionLabel: 'Réinitialiser les filtres' })).toEqual([]);
    expect(shown({ onSecondaryAction: clear })).toEqual([]);
    expect(shown({ secondaryActionLabel: '  ', onSecondaryAction: clear })).toEqual([]);
    expect(
      shown({ actionLabel: 'Élargir la zone', onAction: widen, onSecondaryAction: clear }),
    ).toEqual([['Élargir la zone', 'secondary']]);
  });

  it('keeps working for a screen that passes no second action', () => {
    expect(shown({ actionLabel: 'Chercher un artisan', onAction: widen })).toEqual([
      ['Chercher un artisan', 'secondary'],
    ]);
    expect(shown({})).toEqual([]);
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
