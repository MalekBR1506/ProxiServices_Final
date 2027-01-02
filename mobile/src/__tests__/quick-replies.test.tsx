import type { ReactElement } from 'react';

import { QuickReplies } from '@/components/chat/QuickReplies';
import { quickReplies } from '@/lib/chat';

jest.mock('@/components/ui', () => ({ Chip: 'Chip' }));
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ spacing: { sm: 8, page: 22 } }) }));

type ChipElement = ReactElement<{
  label: string;
  onPress?: () => void;
  accessibilityHint?: string;
}>;

// The component has no state: calling it gives the elements it would show.
function chips(replies: readonly string[], disabled: boolean, onPick: (text: string) => void) {
  const row = QuickReplies({ replies, disabled, onPick }) as ReactElement<{
    children: ChipElement[];
  }> | null;
  return row ? row.props.children : [];
}

describe('the row of quick replies', () => {
  it.each(['PROVIDER', 'CLIENT'])('shows one chip for each reply of the %s', (role) => {
    const replies = quickReplies(role);

    expect(chips(replies, false, jest.fn()).map((chip) => chip.props.label)).toEqual(replies);
  });

  it('tells the screen reader what a tap does', () => {
    for (const chip of chips(quickReplies('CLIENT'), false, jest.fn())) {
      expect(chip.props.accessibilityHint).toBe('quickReplies.hint');
    }
  });

  it('sends exactly the text of the chip that is tapped', () => {
    const onPick = jest.fn();

    chips(quickReplies('PROVIDER'), false, onPick)[1].props.onPress?.();

    expect(onPick.mock.calls).toEqual([['Je suis devant la porte']]);
  });

  it('does nothing on a tap while a message is being sent', () => {
    for (const chip of chips(quickReplies('CLIENT'), true, jest.fn())) {
      expect(chip.props.onPress).toBeUndefined();
    }
  });

  it('shows no row without replies', () => {
    expect(QuickReplies({ replies: [], disabled: false, onPick: jest.fn() })).toBeNull();
  });
});
