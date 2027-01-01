import type { ImageSource } from 'expo-image';

// One bundled photo per category slug of the seed (credits: docs/design/media-credits.md). The
// requires are written out because the bundler needs fixed paths. A category without a photo (a new
// slug in the database) shows the plain card.
const photos: Record<string, ImageSource> = {
  plumbing: require('../../../assets/images/trades/plumbing.jpg'),
  electricity: require('../../../assets/images/trades/electricity.jpg'),
  'ac-repair': require('../../../assets/images/trades/ac-repair.jpg'),
  carpentry: require('../../../assets/images/trades/carpentry.jpg'),
  painting: require('../../../assets/images/trades/painting.jpg'),
  cleaning: require('../../../assets/images/trades/cleaning.jpg'),
  locksmith: require('../../../assets/images/trades/locksmith.jpg'),
  appliances: require('../../../assets/images/trades/appliances.jpg'),
};

export function tradePhoto(slug: string): ImageSource | null {
  return Object.prototype.hasOwnProperty.call(photos, slug) ? photos[slug] : null;
}
