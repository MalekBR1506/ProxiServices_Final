import type { Category } from '@/components/home/trades';
import { ALL_TILE_ICON, categoryTiles, pickTile } from '@/components/search/category-tiles';

function category(slug: string, icon: string): Category {
  return {
    id: slug,
    slug,
    nameFr: `${slug}-fr`,
    nameAr: `${slug}-ar`,
    nameEn: `${slug}-en`,
    icon,
    providerCount: 1,
  };
}

const list = [category('plumbing', 'water'), category('ironwork', 'not-an-icon')];
const known = (name: string) => name === 'water' || name === ALL_TILE_ICON;

describe('categoryTiles', () => {
  it('puts "Toutes" first, then the trades in the order of the server', () => {
    const tiles = categoryTiles(list, null, 'fr', 'Toutes', known);
    expect(tiles.map((tile) => tile.slug)).toEqual([null, 'plumbing', 'ironwork']);
    expect(tiles[0]).toEqual({ slug: null, label: 'Toutes', icon: ALL_TILE_ICON, selected: true });
  });

  it('names the trades in the language of the app', () => {
    expect(categoryTiles(list, null, 'ar', 'الكل', known)[1].label).toBe('plumbing-ar');
    expect(categoryTiles(list, null, 'en', 'All', known)[1].label).toBe('plumbing-en');
  });

  it('marks the chosen trade, and only it', () => {
    const tiles = categoryTiles(list, 'plumbing', 'fr', 'Toutes', known);
    expect(tiles.filter((tile) => tile.selected).map((tile) => tile.slug)).toEqual(['plumbing']);
  });

  it('shows no icon for a name the icon set does not know', () => {
    expect(categoryTiles(list, null, 'fr', 'Toutes', known)[2].icon).toBeNull();
  });

  it('selects "Toutes" for an unknown trade, and while the list loads', () => {
    expect(categoryTiles(list, 'gone', 'fr', 'Toutes', known)[0].selected).toBe(true);
    const loading = categoryTiles(null, 'plumbing', 'fr', 'Toutes', known);
    expect(loading).toHaveLength(1);
    expect(loading[0].selected).toBe(true);
  });
});

describe('pickTile', () => {
  it('chooses a trade, goes back to all when it is tapped again, or on "Toutes"', () => {
    expect(pickTile(null, 'plumbing')).toBe('plumbing');
    expect(pickTile('plumbing', 'ironwork')).toBe('ironwork');
    expect(pickTile('plumbing', 'plumbing')).toBeNull();
    expect(pickTile('plumbing', null)).toBeNull();
  });
});
