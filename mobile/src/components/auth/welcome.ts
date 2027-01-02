import { liveTexts } from '@/i18n/live';

// The welcome slides (first launch): their texts and the small rules of the swipe. No React here, so
// the tests can run it. The texts are in the dictionaries (group "welcome").

export const SLIDE_COUNT = 3;

// The name under the clock, as the design writes it: lower case.
export const WELCOME_NAME = 'depanini';

export const welcomeStrings = liveTexts({
  skip: 'welcome.skip',
  next: 'welcome.next',
  haveAccount: 'welcome.haveAccount',
  createAccount: 'welcome.createAccount',
});

export type Slide = { title: string; text: string };

// One slide, read in the current language. `index` is 0, 1 or 2.
export function welcomeSlide(index: number): Slide {
  const slides = [
    liveTexts({ title: 'welcome.slide1.title', text: 'welcome.slide1.text' }),
    liveTexts({ title: 'welcome.slide2.title', text: 'welcome.slide2.text' }),
    liveTexts({ title: 'welcome.slide3.title', text: 'welcome.slide3.text' }),
  ];
  const slide = slides[Math.min(Math.max(index, 0), SLIDE_COUNT - 1)];
  return { title: slide.title, text: slide.text };
}

// "Page 2 sur 3", read by the screen reader.
export function pageLabel(index: number): string {
  return liveTexts({
    label: ['welcome.page', { current: index + 1, total: SLIDE_COUNT }],
  }).label;
}

// A swipe shorter than this (in points) is a tap, not a swipe.
export const SWIPE_DISTANCE = 40;

// +1 (next slide), -1 (previous one) or 0 for a horizontal move `dx`. In left-to-right languages a
// swipe to the left goes forward; in Arabic (right to left) a swipe to the right does.
export function swipeStep(dx: number, rtl: boolean): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_DISTANCE) return 0;
  const forward = rtl ? dx > 0 : dx < 0;
  return forward ? 1 : -1;
}

// The slide after a move, never outside 0 .. SLIDE_COUNT - 1.
export function moveTo(index: number, step: -1 | 0 | 1): number {
  return Math.min(Math.max(index + step, 0), SLIDE_COUNT - 1);
}

// The last slide: the account choice. "Passer" jumps here.
export const LAST_SLIDE = SLIDE_COUNT - 1;

export function isLastSlide(index: number): boolean {
  return index >= SLIDE_COUNT - 1;
}
