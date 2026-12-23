import type { ReactElement } from 'react';

import { FinalPriceSheet } from '@/components/earnings/FinalPriceSheet';

// The sheet itself (not its form, which needs a renderer for its state): what it gives to the kit Sheet.
// The states of the form (empty, error, valid, sending) are tested through finalPriceView in
// final-price.test.ts.

jest.mock('@/components/ui', () => ({ Sheet: 'Sheet', Button: 'Button', TextField: 'TextField' }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/lib/format', () => ({ formatPriceRange: () => '' }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ spacing: { sm: 8, lg: 16 } }) }));
jest.mock('@/components/earnings/useKeyboardHeight', () => ({ useKeyboardHeight: () => 0 }));

type AnyProps = Record<string, unknown>;

const render = (extra: Partial<Parameters<typeof FinalPriceSheet>[0]> = {}) =>
  FinalPriceSheet({
    visible: true,
    openId: 3,
    onClose: jest.fn(),
    onConfirm: jest.fn(),
    ...extra,
  }) as ReactElement<AnyProps>;

describe('FinalPriceSheet', () => {
  it('is a sheet titled "Prix final de l\'intervention" with its close label', () => {
    const sheet = render();
    expect(sheet.props.title).toBe('finalPrice.title');
    expect(sheet.props.closeLabel).toBe('finalPrice.close');
    expect(sheet.props.visible).toBe(true);
  });

  it('is hidden when it is not visible', () => {
    expect(render({ visible: false }).props.visible).toBe(false);
  });

  it('closes through onClose (backdrop, drag, back button)', () => {
    const onClose = jest.fn();
    (render({ onClose }).props.onClose as () => void)();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('rebuilds its form each time it opens: the key is the open id', () => {
    const form = render({ openId: 7 }).props.children as ReactElement<AnyProps>;
    expect(form.key).toBe('7');
  });

  it('gives the quote to prefill to the form, and an empty text without one', () => {
    const withQuote = render({ quoteText: '85,5' }).props.children as ReactElement<AnyProps>;
    const without = render().props.children as ReactElement<AnyProps>;
    const nullQuote = render({ quoteText: null }).props.children as ReactElement<AnyProps>;
    expect(withQuote.props.quoteText).toBe('85,5');
    expect(without.props.quoteText).toBe('');
    expect(nullQuote.props.quoteText).toBe('');
  });

  it('gives the estimate to the form, or null without one', () => {
    const estimate = {
      minMillimes: 80_000,
      maxMillimes: 100_000,
      status: 'CONFIRMED' as const,
      note: null,
      decidedAt: null,
    };
    const withEstimate = render({ estimate }).props.children as ReactElement<AnyProps>;
    const without = render().props.children as ReactElement<AnyProps>;
    expect(withEstimate.props.estimate).toBe(estimate);
    expect(without.props.estimate).toBeNull();
  });

  it('gives onConfirm and the cancel (the close) to the form', () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    const form = render({ onConfirm, onClose }).props.children as ReactElement<AnyProps>;
    expect(form.props.onConfirm).toBe(onConfirm);
    expect(form.props.onCancel).toBe(onClose);
  });
});
