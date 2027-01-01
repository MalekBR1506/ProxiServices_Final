// Sample bookings and reviews for the seed. Dates are relative to the day the seed runs and are
// only written when a booking is created, so running the seed again keeps the existing dates.

import { createSampleProviders } from './sample-providers';

export type BookingStatus =
  'PENDING' | 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type DelayAnswer = 'ACCEPTED' | 'OTHER_TIME' | 'CANCELLED';

/** A delay announced by the provider (R35), and the answer of the client (null: no answer yet). */
export interface DelayPlan {
  min: number;
  reason: string | null;
  answer: DelayAnswer | null;
}

export interface ReviewPlan {
  id: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface BookingPlan {
  id: string;
  /** null = the demo provider (provider@proxiservice.tn), otherwise the sample provider number. */
  providerNumber: number | null;
  serviceId: string;
  status: BookingStatus;
  scheduledAt: Date;
  createdAt: Date;
  acceptedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  address: string;
  description: string;
  /** The planning of the job in minutes (R35), null when not given. */
  estimatedDurationMin: number | null;
  travelTimeMin: number | null;
  delay: DelayPlan | null;
  review: ReviewPlan | null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const streets = [
  'Avenue Habib Bourguiba',
  'Rue de la République',
  'Avenue de la Liberté',
  'Rue Ibn Khaldoun',
  'Avenue Mohamed V',
  'Rue Farhat Hached',
];

function address(n: number, delegation: string): string {
  return `${((n * 7) % 90) + 3} ${streets[n % streets.length]}, ${delegation}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

interface Draft {
  n: number;
  providerNumber: number | null;
  serviceId: string;
  status: BookingStatus;
  /** Days from today (negative = past) and hour of the day, or an exact offset from now in ms. */
  day?: number;
  hour?: number;
  fromNow?: number;
  /** Created this long before now (days). Completed bookings are created before scheduledAt. */
  createdDaysAgo?: number;
  acceptedDaysAgo?: number;
  description?: string;
  estimatedDurationMin?: number;
  travelTimeMin?: number;
  delay?: DelayPlan;
  review?: { rating: number; comment: string };
}

const demoDrafts: Draft[] = [
  {
    n: 1,
    providerNumber: null,
    serviceId: 'seed-service-demo-1',
    status: 'PENDING',
    day: 3,
    hour: 10,
    createdDaysAgo: 1,
    description: 'Petite fuite sur le raccord du lavabo de la salle de bain.',
  },
  {
    n: 2,
    providerNumber: null,
    serviceId: 'seed-service-demo-2',
    status: 'ACCEPTED',
    day: 5,
    hour: 14,
    createdDaysAgo: 2,
    acceptedDaysAgo: 1,
    description: 'Évier de la salle de bain bouché, l’eau stagne.',
    estimatedDurationMin: 90,
    travelTimeMin: 25,
    delay: {
      min: 20,
      reason: 'L’intervention précédente a duré plus longtemps.',
      answer: 'ACCEPTED',
    },
  },
  {
    n: 3,
    providerNumber: null,
    serviceId: 'seed-service-demo-3',
    status: 'DECLINED',
    day: 4,
    hour: 9,
    createdDaysAgo: 2,
    description: 'Panne de courant dans le salon, le disjoncteur saute.',
  },
  {
    n: 4,
    providerNumber: null,
    serviceId: 'seed-service-demo-1',
    status: 'IN_PROGRESS',
    fromNow: -2 * HOUR,
    createdDaysAgo: 3,
    acceptedDaysAgo: 2,
    description: 'Fuite sous le lavabo de la cuisine, intervention en cours.',
    estimatedDurationMin: 60,
    travelTimeMin: 15,
  },
  {
    n: 5,
    providerNumber: null,
    serviceId: 'seed-service-demo-2',
    status: 'COMPLETED',
    day: -21,
    hour: 10,
    description: 'Évier de la cuisine bouché depuis ce matin.',
    review: {
      rating: 5,
      comment: 'Intervention rapide et propre, le problème est réglé. Je recommande.',
    },
  },
  {
    n: 6,
    providerNumber: null,
    serviceId: 'seed-service-demo-3',
    status: 'CANCELLED',
    day: 2,
    hour: 16,
    createdDaysAgo: 3,
    description: 'Prise qui ne fonctionne plus dans la chambre, finalement annulé.',
  },
  {
    n: 7,
    providerNumber: null,
    serviceId: 'seed-service-demo-1',
    status: 'COMPLETED',
    day: -35,
    hour: 11,
    description: 'Fuite d’eau sous l’évier de la cuisine.',
    review: {
      rating: 4,
      comment: 'Bon travail et service soigné. Un peu de retard à l’arrivée, mais prévenu.',
    },
  },
  {
    n: 8,
    providerNumber: null,
    serviceId: 'seed-service-demo-3',
    status: 'COMPLETED',
    day: -50,
    hour: 15,
    description: 'Le disjoncteur saute dès que j’allume le four.',
    review: {
      rating: 5,
      comment: 'Très professionnel, la panne a été trouvée en quelques minutes. Prix correct.',
    },
  },
];

// One completed, reviewed booking for each of 4 other sample providers (one of them gets a 3).
const otherProviders: { n: number; providerNumber: number; day: number; hour: number }[] = [
  { n: 9, providerNumber: 2, day: -10, hour: 10 },
  { n: 10, providerNumber: 5, day: -14, hour: 15 },
  { n: 11, providerNumber: 9, day: -28, hour: 9 },
  { n: 12, providerNumber: 14, day: -42, hour: 11 },
];
const otherReviews = [
  { rating: 5, comment: 'Travail soigné et très bon contact, merci.' },
  { rating: 4, comment: 'Service correct et prix raisonnable.' },
  { rating: 3, comment: 'Travail correct, mais il a fallu repasser pour une finition.' },
  { rating: 5, comment: 'Excellent, rapide et efficace. Je referai appel à lui.' },
];

export function createSampleBookings(now: Date = new Date()): BookingPlan[] {
  const providers = createSampleProviders();

  const at = (day: number, hour: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + day);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  const ago = (days: number) => new Date(now.getTime() - days * DAY);

  const drafts: Draft[] = [
    ...demoDrafts,
    ...otherProviders.map(({ n, providerNumber, day, hour }, index): Draft => {
      const provider = providers[providerNumber - 1];
      return {
        n,
        providerNumber,
        serviceId: provider.services[0].id,
        status: 'COMPLETED',
        day,
        hour,
        description: `Demande d’intervention : ${provider.services[0].title.toLowerCase()}.`,
        review: otherReviews[index],
      };
    }),
  ];

  return drafts.map((draft): BookingPlan => {
    const scheduledAt =
      draft.fromNow === undefined
        ? at(draft.day ?? 0, draft.hour ?? 10)
        : new Date(now.getTime() + draft.fromNow);
    const delegation =
      draft.providerNumber === null ? 'Ben Arous' : providers[draft.providerNumber - 1].delegation;

    let createdAt = draft.createdDaysAgo === undefined ? ago(1) : ago(draft.createdDaysAgo);
    let acceptedAt: Date | null = null;
    let startedAt: Date | null = null;
    let completedAt: Date | null = null;

    if (draft.status === 'ACCEPTED') {
      acceptedAt = ago(draft.acceptedDaysAgo ?? 1);
    } else if (draft.status === 'IN_PROGRESS') {
      acceptedAt = ago(draft.acceptedDaysAgo ?? 2);
      startedAt = new Date(scheduledAt.getTime() + 10 * MINUTE);
    } else if (draft.status === 'COMPLETED') {
      createdAt = new Date(scheduledAt.getTime() - 4 * DAY);
      acceptedAt = new Date(scheduledAt.getTime() - 3 * DAY);
      startedAt = new Date(scheduledAt.getTime() + 10 * MINUTE);
      completedAt = new Date(scheduledAt.getTime() + 2 * HOUR);
    }

    return {
      id: `seed-booking-${pad(draft.n)}`,
      providerNumber: draft.providerNumber,
      serviceId: draft.serviceId,
      status: draft.status,
      scheduledAt,
      createdAt,
      acceptedAt,
      startedAt,
      completedAt,
      address: address(draft.n, delegation),
      description: draft.description ?? '',
      estimatedDurationMin: draft.estimatedDurationMin ?? null,
      travelTimeMin: draft.travelTimeMin ?? null,
      delay: draft.delay ?? null,
      review:
        draft.review && completedAt
          ? {
              id: `seed-review-${pad(draft.n)}`,
              ...draft.review,
              createdAt: new Date(completedAt.getTime() + DAY),
            }
          : null,
    };
  });
}
