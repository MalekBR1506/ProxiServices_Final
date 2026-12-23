// The tips and the welcome checklist of a provider (docs/api-contract.md, "Provider tips"). Pure
// functions of the provider's own numbers: no database here, so every rule is tested alone. The app
// turns each code into a sentence in the language of the user.

export type ProviderNumbers = {
  status: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  bioLength: number;
  hasLocation: boolean;
  categories: number;
  services: number;
  // Services with a price (priceMin or priceMax).
  pricedServices: number;
  ratingAvg: number;
  ratingCount: number;
  // Requests waiting for an answer for more than PENDING_TOO_LONG_HOURS.
  stalePending: number;
  // The requests the provider answered (accepted or declined), ever.
  answered: number;
  declined: number;
  completed: number;
};

export const BIO_MIN = 40;
export const PENDING_TOO_LONG_HOURS = 12;
export const MAX_TIPS = 3;
// Rules that need some history do not speak before this number of cases.
export const MIN_ANSWERED = 5;
export const MIN_COMPLETED = 3;
export const MIN_RATINGS_FOR_QUALITY = 5;
export const LOW_RATING = 3.5;
export const DECLINE_RATE_HIGH = 0.5;

export const TIP_CODES = [
  'ADD_CATEGORY',
  'ADD_SERVICE',
  'COMPLETE_BIO',
  'ADD_PRICES',
  'SET_LOCATION',
  'ANSWER_PENDING',
  'ACCEPT_MORE',
  'ASK_REVIEWS',
  'IMPROVE_QUALITY',
] as const;
export type TipCode = (typeof TIP_CODES)[number];

// One rule each, in the order of importance: what stops a client from finding the provider comes
// first, then the habits. Only the first MAX_TIPS that apply are given.
const RULES: Record<TipCode, (n: ProviderNumbers) => boolean> = {
  ADD_CATEGORY: (n) => n.categories === 0,
  ADD_SERVICE: (n) => n.services === 0,
  COMPLETE_BIO: (n) => n.bioLength < BIO_MIN,
  ADD_PRICES: (n) => n.services > 0 && n.pricedServices === 0,
  SET_LOCATION: (n) => !n.hasLocation,
  ANSWER_PENDING: (n) => n.stalePending > 0,
  ACCEPT_MORE: (n) => n.answered >= MIN_ANSWERED && n.declined / n.answered > DECLINE_RATE_HIGH,
  ASK_REVIEWS: (n) => n.completed >= MIN_COMPLETED && n.ratingCount * 2 < n.completed,
  IMPROVE_QUALITY: (n) => n.ratingCount >= MIN_RATINGS_FOR_QUALITY && n.ratingAvg < LOW_RATING,
};

export function computeTips(numbers: ProviderNumbers): TipCode[] {
  return TIP_CODES.filter((code) => RULES[code](numbers)).slice(0, MAX_TIPS);
}

export const CHECKLIST_CODES = [
  'BIO',
  'CATEGORY',
  'SERVICE',
  'PRICE',
  'LOCATION',
  'APPROVED',
] as const;
export type ChecklistCode = (typeof CHECKLIST_CODES)[number];

const DONE: Record<ChecklistCode, (n: ProviderNumbers) => boolean> = {
  BIO: (n) => n.bioLength >= BIO_MIN,
  CATEGORY: (n) => n.categories > 0,
  SERVICE: (n) => n.services > 0,
  PRICE: (n) => n.pricedServices > 0,
  LOCATION: (n) => n.hasLocation,
  APPROVED: (n) => n.status === 'APPROVED',
};

export type Checklist = {
  // 0 to 100, a whole number: the done steps over all the steps.
  percent: number;
  items: { code: ChecklistCode; done: boolean }[];
};

export function computeChecklist(numbers: ProviderNumbers): Checklist {
  const items = CHECKLIST_CODES.map((code) => ({ code, done: DONE[code](numbers) }));
  const done = items.filter((item) => item.done).length;
  return { percent: Math.round((done / items.length) * 100), items };
}
