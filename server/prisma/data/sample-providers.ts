// Deterministic sample providers for the seed. No dependency: a tiny seeded random generator
// makes the data identical on every laptop and on every run.

import { delegations } from './delegations';

export type CategorySlug =
  | 'plumbing'
  | 'electricity'
  | 'ac-repair'
  | 'carpentry'
  | 'painting'
  | 'cleaning'
  | 'locksmith'
  | 'appliances';

export interface ServiceTemplate {
  title: string;
  description: string;
  priceMin: number; // DT
  priceMax: number; // DT
  durationMin: number; // minutes
}

export const serviceTemplates: Record<CategorySlug, ServiceTemplate[]> = {
  plumbing: [
    {
      title: 'Réparation de fuite d’eau',
      description: 'Recherche et réparation de fuite sur tuyauterie, chasse d’eau ou siphon.',
      priceMin: 30,
      priceMax: 80,
      durationMin: 60,
    },
    {
      title: 'Débouchage de canalisation',
      description: 'Débouchage d’évier, de douche ou de canalisation principale.',
      priceMin: 40,
      priceMax: 90,
      durationMin: 60,
    },
    {
      title: 'Installation de sanitaires',
      description: 'Pose de lavabo, WC, douche ou baignoire avec raccordements.',
      priceMin: 80,
      priceMax: 250,
      durationMin: 180,
    },
    {
      title: 'Remplacement de robinetterie',
      description: 'Changement de mitigeur ou de robinet de cuisine et de salle de bain.',
      priceMin: 25,
      priceMax: 70,
      durationMin: 45,
    },
  ],
  electricity: [
    {
      title: 'Dépannage électrique',
      description: 'Recherche de panne, remplacement de disjoncteur ou de fusible.',
      priceMin: 30,
      priceMax: 90,
      durationMin: 60,
    },
    {
      title: 'Installation de prises et interrupteurs',
      description: 'Pose ou remplacement de prises, interrupteurs et points lumineux.',
      priceMin: 40,
      priceMax: 120,
      durationMin: 90,
    },
    {
      title: 'Remplacement de tableau électrique',
      description: 'Mise aux normes et remplacement du tableau électrique du logement.',
      priceMin: 150,
      priceMax: 400,
      durationMin: 240,
    },
    {
      title: 'Installation de luminaires',
      description: 'Pose de lustres, spots encastrés et appliques.',
      priceMin: 35,
      priceMax: 100,
      durationMin: 75,
    },
  ],
  'ac-repair': [
    {
      title: 'Entretien de climatiseur',
      description: 'Nettoyage des filtres et de l’unité, contrôle du fonctionnement.',
      priceMin: 50,
      priceMax: 90,
      durationMin: 60,
    },
    {
      title: 'Recharge de gaz',
      description: 'Détection de fuite et recharge de gaz réfrigérant.',
      priceMin: 80,
      priceMax: 160,
      durationMin: 90,
    },
    {
      title: 'Installation de climatiseur split',
      description: 'Pose de l’unité intérieure et extérieure, mise en service.',
      priceMin: 120,
      priceMax: 250,
      durationMin: 180,
    },
    {
      title: 'Dépannage de climatiseur',
      description: 'Diagnostic et réparation d’un climatiseur qui ne refroidit plus.',
      priceMin: 60,
      priceMax: 150,
      durationMin: 90,
    },
  ],
  carpentry: [
    {
      title: 'Réparation de porte ou de fenêtre',
      description: 'Réglage, remplacement de charnières et réparation de menuiseries.',
      priceMin: 40,
      priceMax: 120,
      durationMin: 90,
    },
    {
      title: 'Fabrication de placard sur mesure',
      description: 'Conception et pose d’un placard ou d’un dressing sur mesure.',
      priceMin: 400,
      priceMax: 1500,
      durationMin: 480,
    },
    {
      title: 'Pose de parquet',
      description: 'Fourniture de conseils et pose de parquet stratifié ou massif.',
      priceMin: 200,
      priceMax: 600,
      durationMin: 300,
    },
    {
      title: 'Montage de meubles',
      description: 'Montage de meubles en kit : cuisine, chambre, bureau.',
      priceMin: 30,
      priceMax: 100,
      durationMin: 90,
    },
  ],
  painting: [
    {
      title: 'Peinture de chambre',
      description: 'Préparation des murs et peinture d’une chambre, deux couches.',
      priceMin: 150,
      priceMax: 350,
      durationMin: 360,
    },
    {
      title: 'Peinture d’appartement complet',
      description: 'Peinture intérieure d’un appartement, murs et plafonds.',
      priceMin: 800,
      priceMax: 2200,
      durationMin: 960,
    },
    {
      title: 'Enduit et rénovation de murs',
      description: 'Rebouchage, enduit et ponçage avant peinture.',
      priceMin: 200,
      priceMax: 600,
      durationMin: 480,
    },
    {
      title: 'Peinture de façade',
      description: 'Nettoyage et peinture de façade extérieure.',
      priceMin: 500,
      priceMax: 1800,
      durationMin: 720,
    },
  ],
  cleaning: [
    {
      title: 'Ménage à domicile',
      description: 'Nettoyage complet du logement : sols, cuisine, salle de bain.',
      priceMin: 40,
      priceMax: 80,
      durationMin: 180,
    },
    {
      title: 'Nettoyage de fin de chantier',
      description: 'Remise en état après travaux : poussière, résidus de peinture et de plâtre.',
      priceMin: 150,
      priceMax: 400,
      durationMin: 360,
    },
    {
      title: 'Nettoyage de vitres',
      description: 'Nettoyage des vitres et des baies vitrées, intérieur et extérieur.',
      priceMin: 30,
      priceMax: 90,
      durationMin: 120,
    },
    {
      title: 'Nettoyage de canapés et de tapis',
      description: 'Lavage et désinfection de canapés, fauteuils et tapis.',
      priceMin: 50,
      priceMax: 150,
      durationMin: 120,
    },
  ],
  locksmith: [
    {
      title: 'Ouverture de porte',
      description: 'Ouverture de porte claquée ou verrouillée, sans dégât si possible.',
      priceMin: 50,
      priceMax: 120,
      durationMin: 30,
    },
    {
      title: 'Changement de serrure',
      description: 'Remplacement de serrure ou de cylindre de porte d’entrée.',
      priceMin: 60,
      priceMax: 180,
      durationMin: 60,
    },
    {
      title: 'Installation de serrure de sécurité',
      description: 'Pose de serrure multipoints ou de porte blindée.',
      priceMin: 120,
      priceMax: 350,
      durationMin: 90,
    },
    {
      title: 'Duplication de clés',
      description: 'Reproduction de clés standard et de clés de sécurité.',
      priceMin: 5,
      priceMax: 20,
      durationMin: 15,
    },
  ],
  appliances: [
    {
      title: 'Réparation de machine à laver',
      description: 'Diagnostic et réparation : pompe, courroie, carte électronique.',
      priceMin: 50,
      priceMax: 140,
      durationMin: 90,
    },
    {
      title: 'Réparation de réfrigérateur',
      description: 'Réparation de réfrigérateur ou de congélateur qui ne refroidit plus.',
      priceMin: 60,
      priceMax: 160,
      durationMin: 120,
    },
    {
      title: 'Réparation de four et de cuisinière',
      description: 'Remplacement de résistance, thermostat ou bouton de cuisinière.',
      priceMin: 50,
      priceMax: 130,
      durationMin: 90,
    },
    {
      title: 'Installation de lave-vaisselle',
      description: 'Raccordement et mise en service d’un lave-vaisselle.',
      priceMin: 40,
      priceMax: 90,
      durationMin: 75,
    },
  ],
};

export const categorySlugs = Object.keys(serviceTemplates) as CategorySlug[];

export interface SampleService extends ServiceTemplate {
  id: string;
  categorySlug: CategorySlug;
}

export interface SampleProvider {
  id: string;
  profileId: string;
  name: string;
  email: string;
  phone: string;
  bio: string;
  delegation: string;
  latitude: number;
  longitude: number;
  categorySlugs: CategorySlug[];
  services: SampleService[];
}

const RANDOM_SEED = 0x5eed1234;

// mulberry32: small, fast and deterministic.
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tradeFr: Record<CategorySlug, string> = {
  plumbing: 'plombier',
  electricity: 'électricien',
  'ac-repair': 'technicien en climatisation',
  carpentry: 'menuisier',
  painting: 'peintre en bâtiment',
  cleaning: 'agent de nettoyage',
  locksmith: 'serrurier',
  appliances: 'réparateur d’électroménager',
};

// Names and delegations are written out so the list is easy to read and review.
// Delegations in the far west (Oued Ellil, Tebourba, Djedeida) are left out on purpose:
// a 2 km offset around them would leave Greater Tunis (longitude 10.0 to 10.4).
const people: { name: string; delegation: string }[] = [
  { name: 'Mohamed Ben Salah', delegation: 'Tunis' },
  { name: 'Ahmed Jlassi', delegation: 'Le Bardo' },
  { name: 'Youssef Mejri', delegation: 'La Marsa' },
  { name: 'Walid Chebbi', delegation: 'Carthage' },
  { name: 'Karim Bouzid', delegation: 'La Goulette' },
  { name: 'Mehdi Hammami', delegation: 'Ariana Ville' },
  { name: 'Slim Ben Ammar', delegation: 'La Soukra' },
  { name: 'Nizar Dridi', delegation: 'Raoued' },
  { name: 'Salma Ben Youssef', delegation: 'Ben Arous' },
  { name: 'Hichem Karray', delegation: 'Radès' },
  { name: 'Fares Ayari', delegation: 'Ezzahra' },
  { name: 'Ines Rezgui', delegation: 'Mégrine' },
  { name: 'Rami Khemiri', delegation: 'Hammam Lif' },
  { name: 'Hedi Sassi', delegation: 'El Mourouj' },
  { name: 'Ghassen Zouari', delegation: 'Manouba' },
  { name: 'Bilel Haddad', delegation: 'Den Den' },
  { name: 'Hela Mabrouk', delegation: 'Ettadhamen' },
  { name: 'Oussama Tlili', delegation: 'Sidi Thabet' },
  { name: 'Lotfi Gharbi', delegation: 'Fouchana' },
  { name: 'Skander Jebali', delegation: 'Ben Arous' },
];

// Greater Tunis bounds. Every generated point is clamped inside them.
const LAT_MIN = 36.6;
const LAT_MAX = 37.2;
const LON_MIN = 10.0;
const LON_MAX = 10.4;

// About 2 km: 0.018 degrees of latitude, 0.0225 degrees of longitude at this latitude.
const MAX_LAT_OFFSET = 0.018;
const MAX_LON_OFFSET = 0.0225;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round5 = (value: number) => Math.round(value * 1e5) / 1e5;
const pad = (n: number) => String(n).padStart(2, '0');

export function createSampleProviders(): SampleProvider[] {
  const random = createRandom(RANDOM_SEED);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));

  return people.map(({ name, delegation: delegationName }, index) => {
    const n = index + 1;
    const delegation = delegations.find((d) => d.name === delegationName);
    if (!delegation) {
      throw new Error(`Unknown delegation "${delegationName}" in sample providers`);
    }

    // Every category is used: provider n starts with category n, then 0 to 2 extra ones.
    const mainSlug = categorySlugs[index % categorySlugs.length];
    const chosen: CategorySlug[] = [mainSlug];
    const extra = int(0, 2);
    while (chosen.length < 1 + extra) {
      const candidate = categorySlugs[int(0, categorySlugs.length - 1)];
      if (!chosen.includes(candidate)) {
        chosen.push(candidate);
      }
    }

    // 2 to 4 distinct services, each one in one of the provider's categories.
    const pool = chosen.flatMap((slug) =>
      serviceTemplates[slug].map((template) => ({ slug, template })),
    );
    const serviceCount = int(2, 4);
    const services: SampleService[] = [];
    while (services.length < serviceCount) {
      const [picked] = pool.splice(int(0, pool.length - 1), 1);
      services.push({
        id: `seed-service-${pad(n)}-${services.length + 1}`,
        categorySlug: picked.slug,
        ...picked.template,
      });
    }

    const latitude = round5(
      clamp(delegation.latitude + (random() * 2 - 1) * MAX_LAT_OFFSET, LAT_MIN, LAT_MAX),
    );
    const longitude = round5(
      clamp(delegation.longitude + (random() * 2 - 1) * MAX_LON_OFFSET, LON_MIN, LON_MAX),
    );

    // Tunisian mobile numbers start with 2, 4, 5 or 9.
    const phone = `+216${[2, 4, 5, 9][int(0, 3)]}${int(0, 9999999).toString().padStart(7, '0')}`;
    const years = int(3, 20);

    return {
      id: `seed-provider-${pad(n)}`,
      profileId: `seed-profile-${pad(n)}`,
      name,
      email: `provider${pad(n)}@proxiservice.tn`,
      phone,
      bio: `${tradeFr[mainSlug][0].toUpperCase()}${tradeFr[mainSlug].slice(1)} à ${delegation.name}, ${years} ans d’expérience. Devis gratuit, déplacement dans le Grand Tunis.`,
      delegation: delegation.name,
      latitude,
      longitude,
      categorySlugs: chosen,
      services,
    };
  });
}
