// Demo data outside Greater Tunis for the seed: providers in 8 more governorates, clients who live
// there, and a few bookings between them. Written out by hand (no random), so it is easy to review.
//
// Positions: points in the town of each provider or client, a few hundred metres from the town centre
// used by server/lib/geo (governorates.ts). The seed derives the governorate and the area from the
// position with placeOf(), and stops if it does not give the governorate written here.
// Addresses: main streets of each town; the house numbers are made up. Names and phone numbers are
// made up too (no real person).

import type { Governorate } from '../../app/generated/prisma/client';
import { serviceTemplates, type CategorySlug, type SampleService } from './sample-providers';

export interface RegionalProvider {
  id: string;
  profileId: string;
  name: string;
  email: string;
  phone: string;
  bio: string;
  /** The governorate placeOf() must give for the position (checked by the seed and the tests). */
  governorate: Governorate;
  latitude: number;
  longitude: number;
  categorySlugs: CategorySlug[];
  services: SampleService[];
}

export interface RegionalClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  governorate: Governorate;
  address: string;
  latitude: number;
  longitude: number;
}

interface ProviderDraft {
  n: number;
  name: string;
  phone: string;
  town: string;
  governorate: Governorate;
  latitude: number;
  longitude: number;
  /** The main trade first, then the others; and the service templates used (index in each trade). */
  trades: { slug: CategorySlug; templates: number[] }[];
  years: number;
}

const tradeFr: Record<CategorySlug, string> = {
  plumbing: 'Plombier',
  electricity: 'Électricien',
  'ac-repair': 'Technicien en climatisation',
  carpentry: 'Menuisier',
  painting: 'Peintre en bâtiment',
  cleaning: 'Agent de nettoyage',
  locksmith: 'Serrurier',
  appliances: 'Réparateur d’électroménager',
};

// Numbers 21 to 34 follow the 20 sample providers of Greater Tunis (sample-providers.ts).
const providerDrafts: ProviderDraft[] = [
  {
    n: 21,
    name: 'Anis Ben Hassen',
    phone: '+21698410021',
    town: 'Nabeul',
    governorate: 'NABEUL',
    latitude: 36.452,
    longitude: 10.734,
    trades: [{ slug: 'plumbing', templates: [0, 1, 3] }],
    years: 12,
  },
  {
    n: 22,
    name: 'Rim Chaouch',
    phone: '+21655410022',
    town: 'Nabeul',
    governorate: 'NABEUL',
    latitude: 36.4595,
    longitude: 10.7405,
    trades: [{ slug: 'cleaning', templates: [0, 1] }],
    years: 6,
  },
  {
    n: 23,
    name: 'Nabil Gharsallah',
    phone: '+21697410023',
    town: 'Sousse',
    governorate: 'SOUSSE',
    latitude: 35.829,
    longitude: 10.63,
    trades: [
      { slug: 'ac-repair', templates: [0, 1] },
      { slug: 'appliances', templates: [0] },
    ],
    years: 9,
  },
  {
    n: 24,
    name: 'Amira Ben Romdhane',
    phone: '+21652410024',
    town: 'Sousse',
    governorate: 'SOUSSE',
    latitude: 35.8215,
    longitude: 10.6395,
    trades: [{ slug: 'painting', templates: [0, 1] }],
    years: 7,
  },
  {
    n: 25,
    name: 'Mourad Ellouze',
    phone: '+21698410025',
    town: 'Sfax',
    governorate: 'SFAX',
    latitude: 34.745,
    longitude: 10.755,
    trades: [{ slug: 'electricity', templates: [0, 1, 3] }],
    years: 15,
  },
  {
    n: 26,
    name: 'Faten Kammoun',
    phone: '+21622410026',
    town: 'Sfax',
    governorate: 'SFAX',
    latitude: 34.735,
    longitude: 10.75,
    trades: [{ slug: 'appliances', templates: [0, 1] }],
    years: 8,
  },
  {
    n: 27,
    name: 'Khaled Frikha',
    phone: '+21697410027',
    town: 'Sfax',
    governorate: 'SFAX',
    latitude: 34.748,
    longitude: 10.765,
    trades: [
      { slug: 'carpentry', templates: [0, 1] },
      { slug: 'painting', templates: [0] },
    ],
    years: 20,
  },
  {
    n: 28,
    name: 'Sami Ben Othman',
    phone: '+21654410028',
    town: 'Bizerte',
    governorate: 'BIZERTE',
    latitude: 37.27,
    longitude: 9.87,
    trades: [{ slug: 'locksmith', templates: [0, 1] }],
    years: 11,
  },
  {
    n: 29,
    name: 'Leila Bouraoui',
    phone: '+21629410029',
    town: 'Bizerte',
    governorate: 'BIZERTE',
    latitude: 37.278,
    longitude: 9.865,
    trades: [{ slug: 'cleaning', templates: [0, 2] }],
    years: 5,
  },
  {
    n: 30,
    name: 'Ali Haddad',
    phone: '+21698410030',
    town: 'Gabès',
    governorate: 'GABES',
    latitude: 33.885,
    longitude: 10.095,
    trades: [
      { slug: 'plumbing', templates: [0, 2] },
      { slug: 'electricity', templates: [0] },
    ],
    years: 14,
  },
  {
    n: 31,
    name: 'Nour Ben Messaoud',
    phone: '+21650410031',
    town: 'Gabès',
    governorate: 'GABES',
    latitude: 33.878,
    longitude: 10.102,
    trades: [{ slug: 'ac-repair', templates: [0, 2] }],
    years: 4,
  },
  {
    n: 32,
    name: 'Tarek Ben Abdallah',
    phone: '+21697410032',
    town: 'Monastir',
    governorate: 'MONASTIR',
    latitude: 35.768,
    longitude: 10.815,
    trades: [{ slug: 'painting', templates: [0, 1] }],
    years: 10,
  },
  {
    n: 33,
    name: 'Imed Saidi',
    phone: '+21658410033',
    town: 'Kairouan',
    governorate: 'KAIROUAN',
    latitude: 35.675,
    longitude: 10.095,
    trades: [{ slug: 'electricity', templates: [0, 2] }],
    years: 13,
  },
  {
    n: 34,
    name: 'Wafa Jaziri',
    phone: '+21623410034',
    town: 'Mahdia',
    governorate: 'MAHDIA',
    latitude: 35.502,
    longitude: 11.058,
    trades: [{ slug: 'appliances', templates: [0, 1] }],
    years: 6,
  },
];

export function createRegionalProviders(): RegionalProvider[] {
  return providerDrafts.map((draft) => {
    let serviceNumber = 0;
    const services = draft.trades.flatMap(({ slug, templates }) =>
      templates.map((index): SampleService => {
        serviceNumber += 1;
        return {
          id: `seed-service-${draft.n}-${serviceNumber}`,
          categorySlug: slug,
          ...serviceTemplates[slug][index],
        };
      }),
    );
    const trade = tradeFr[draft.trades[0].slug];
    return {
      id: `seed-provider-${draft.n}`,
      profileId: `seed-profile-${draft.n}`,
      name: draft.name,
      email: `provider${draft.n}@proxiservice.tn`,
      phone: draft.phone,
      bio: `${trade} à ${draft.town}, ${draft.years} ans d’expérience. Devis gratuit, déplacement à ${draft.town} et aux alentours.`,
      governorate: draft.governorate,
      latitude: draft.latitude,
      longitude: draft.longitude,
      categorySlugs: draft.trades.map(({ slug }) => slug),
      services,
    };
  });
}

export const regionalClients: RegionalClient[] = [
  {
    id: 'seed-client-sfax',
    name: 'Hana Turki',
    email: 'client.sfax@proxiservice.tn',
    phone: '+21629410101',
    governorate: 'SFAX',
    address: '12 Avenue Habib Bourguiba, Sfax',
    latitude: 34.739,
    longitude: 10.758,
  },
  {
    id: 'seed-client-sousse',
    name: 'Yassine Mansour',
    phone: '+21655410102',
    email: 'client.sousse@proxiservice.tn',
    governorate: 'SOUSSE',
    address: '27 Avenue Habib Bourguiba, Sousse',
    latitude: 35.827,
    longitude: 10.638,
  },
  {
    id: 'seed-client-bizerte',
    name: 'Sarra Ben Jemaa',
    email: 'client.bizerte@proxiservice.tn',
    phone: '+21698410103',
    governorate: 'BIZERTE',
    address: '8 Avenue Habib Bourguiba, Bizerte',
    latitude: 37.2755,
    longitude: 9.871,
  },
  {
    id: 'seed-client-gabes',
    name: 'Hamza Ouni',
    email: 'client.gabes@proxiservice.tn',
    phone: '+21650410104',
    governorate: 'GABES',
    address: '41 Avenue Farhat Hached, Gabès',
    latitude: 33.883,
    longitude: 10.099,
  },
  {
    id: 'seed-client-nabeul',
    name: 'Olfa Ben Amor',
    email: 'client.nabeul@proxiservice.tn',
    phone: '+21624410105',
    governorate: 'NABEUL',
    address: '15 Avenue Habib Thameur, Nabeul',
    latitude: 36.454,
    longitude: 10.736,
  },
];

export type RegionalBookingStatus = 'PENDING' | 'ACCEPTED' | 'COMPLETED';

export interface RegionalBookingPlan {
  id: string;
  clientId: string;
  providerProfileId: string;
  serviceId: string;
  status: RegionalBookingStatus;
  scheduledAt: Date;
  createdAt: Date;
  acceptedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  /** The address and the position of the job: the client's home. */
  address: string;
  latitude: number;
  longitude: number;
  description: string;
  review: { id: string; rating: number; comment: string; createdAt: Date } | null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const bookingDrafts: {
  n: number;
  client: string;
  provider: number;
  status: RegionalBookingStatus;
  day: number;
  hour: number;
  description: string;
  review?: { rating: number; comment: string };
}[] = [
  {
    n: 1,
    client: 'seed-client-sfax',
    provider: 25,
    status: 'COMPLETED',
    day: -6,
    hour: 10,
    description: 'Le disjoncteur saute dès que le four est allumé.',
    review: { rating: 5, comment: 'Panne trouvée en une demi-heure, travail propre.' },
  },
  {
    n: 2,
    client: 'seed-client-sousse',
    provider: 23,
    status: 'ACCEPTED',
    day: 2,
    hour: 9,
    description: 'Le climatiseur du salon ne refroidit plus et fait du bruit.',
  },
  {
    n: 3,
    client: 'seed-client-bizerte',
    provider: 28,
    status: 'PENDING',
    day: 3,
    hour: 14,
    description: 'Serrure de la porte d’entrée bloquée, la clé ne tourne plus.',
  },
  {
    n: 4,
    client: 'seed-client-gabes',
    provider: 30,
    status: 'COMPLETED',
    day: -12,
    hour: 11,
    description: 'Fuite sous l’évier de la cuisine, le meuble est mouillé.',
    review: { rating: 4, comment: 'Bon travail, il est arrivé avec un peu de retard.' },
  },
  {
    n: 5,
    client: 'seed-client-nabeul',
    provider: 21,
    status: 'PENDING',
    day: 1,
    hour: 16,
    description: 'Chasse d’eau qui coule en continu dans la salle de bain.',
  },
];

// Dates are relative to the day the seed runs, like sample-bookings.ts.
export function createRegionalBookings(now: Date = new Date()): RegionalBookingPlan[] {
  const providers = createRegionalProviders();
  const at = (day: number, hour: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + day);
    date.setHours(hour, 0, 0, 0);
    return date;
  };

  return bookingDrafts.map((draft) => {
    const client = regionalClients.find(({ id }) => id === draft.client);
    const provider = providers.find(
      ({ profileId }) => profileId === `seed-profile-${draft.provider}`,
    );
    if (!client || !provider) throw new Error(`Unknown client or provider in booking r${draft.n}`);

    const scheduledAt = at(draft.day, draft.hour);
    const completed = draft.status === 'COMPLETED';
    // A booking in the future was asked yesterday; a completed one 4 days before the job.
    const createdAt = completed
      ? new Date(scheduledAt.getTime() - 4 * DAY)
      : new Date(now.getTime() - DAY);
    const acceptedAt = draft.status === 'PENDING' ? null : new Date(createdAt.getTime() + 3 * HOUR);
    const startedAt = completed ? new Date(scheduledAt.getTime() + 10 * MINUTE) : null;
    const completedAt = completed ? new Date(scheduledAt.getTime() + 2 * HOUR) : null;

    return {
      id: `seed-booking-r${draft.n}`,
      clientId: client.id,
      providerProfileId: provider.profileId,
      serviceId: provider.services[0].id,
      status: draft.status,
      scheduledAt,
      createdAt,
      acceptedAt,
      startedAt,
      completedAt,
      address: client.address,
      latitude: client.latitude,
      longitude: client.longitude,
      description: draft.description,
      review:
        draft.review && completedAt
          ? {
              id: `seed-review-r${draft.n}`,
              ...draft.review,
              createdAt: new Date(completedAt.getTime() + DAY),
            }
          : null,
    };
  });
}
