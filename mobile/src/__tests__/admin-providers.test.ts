import {
  actionKey,
  actionsFor,
  afterStatusChange,
  appendProviders,
  categoryName,
  changeErrorKey,
  isAdminProvidersPage,
  providerPath,
  providersPath,
  reloadAfterError,
  type AdminProvider,
} from '@/lib/admin-providers';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

// The pure logic of the admin providers screen (GET and PATCH /api/admin/providers).

const provider = (id: string, extra: Partial<AdminProvider> = {}): AdminProvider => ({
  id,
  name: `Artisan ${id}`,
  email: `${id}@proxiservice.tn`,
  phone: '+21698765432',
  delegation: 'Ben Arous',
  bio: '',
  categories: [{ slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' }],
  servicesCount: 2,
  ratingAvg: 0,
  ratingCount: 0,
  status: 'PENDING',
  registeredAt: '2026-12-04T09:30:00.000Z',
  ...extra,
});

describe('paths', () => {
  it('asks one status, by pages of 50', () => {
    expect(providersPath('PENDING', 2)).toBe('/api/admin/providers?status=PENDING&page=2&limit=50');
  });

  it('encodes the id of the PATCH', () => {
    expect(providerPath('a/b')).toBe('/api/admin/providers/a%2Fb');
  });
});

describe('actions', () => {
  it('follows the table of the contract', () => {
    expect(actionsFor('PENDING')).toEqual(['approve', 'suspend']);
    expect(actionsFor('APPROVED')).toEqual(['suspend']);
    expect(actionsFor('SUSPENDED')).toEqual(['approve']);
  });

  it('names the action after the status: reinstate a suspended one, reject a pending one', () => {
    expect(actionKey('approve', 'PENDING')).toBe('approve');
    expect(actionKey('approve', 'SUSPENDED')).toBe('reinstate');
    expect(actionKey('suspend', 'PENDING')).toBe('reject');
    expect(actionKey('suspend', 'APPROVED')).toBe('suspend');
  });
});

describe('errors', () => {
  it('gives EMAIL_NOT_VERIFIED its own message, not the generic one', () => {
    expect(changeErrorKey('EMAIL_NOT_VERIFIED')).toBe('admin.providers.errors.emailNotVerified');
    expect(changeErrorKey('EMAIL_NOT_VERIFIED')).not.toBe(changeErrorKey('INTERNAL_ERROR'));
  });

  it('maps the other codes, and reloads only when the provider changed or is gone', () => {
    expect(changeErrorKey('INVALID_TRANSITION')).toBe('admin.providers.errors.invalidTransition');
    expect(changeErrorKey('NOT_FOUND')).toBe('admin.providers.errors.notFound');
    expect(changeErrorKey('NETWORK_ERROR')).toBe('errors.network');
    expect(changeErrorKey('INTERNAL_ERROR')).toBe('errors.generic');
    expect(reloadAfterError('INVALID_TRANSITION')).toBe(true);
    expect(reloadAfterError('NOT_FOUND')).toBe(true);
    expect(reloadAfterError('NETWORK_ERROR')).toBe(false);
  });
});

describe('the list', () => {
  it('removes at once a provider whose status leaves the filter', () => {
    const items = [provider('a'), provider('b')];
    const changed = provider('a', { status: 'APPROVED' });
    expect(afterStatusChange(items, changed, 'PENDING').map((item) => item.id)).toEqual(['b']);
  });

  it('replaces a provider that stays in the filter', () => {
    const items = [provider('a'), provider('b')];
    const changed = provider('b', { name: 'Nouveau nom' });
    expect(afterStatusChange(items, changed, 'PENDING')[1].name).toBe('Nouveau nom');
  });

  it('adds the next page without a provider twice', () => {
    const shown = [provider('a'), provider('b')];
    expect(appendProviders(shown, [provider('b'), provider('c')]).map((item) => item.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('names a category in the language of the app', () => {
    const category = provider('a').categories[0];
    expect(categoryName(category, 'fr')).toBe('Plomberie');
    expect(categoryName(category, 'en')).toBe('Plumbing');
    expect(categoryName(category, 'ar')).toBe('سباكة');
  });

  it('checks the answer of the list', () => {
    expect(isAdminProvidersPage({ items: [provider('a')], page: 1, limit: 50, total: 1 })).toBe(
      true,
    );
    expect(isAdminProvidersPage({ items: [{ id: 'a' }], page: 1, limit: 50, total: 1 })).toBe(
      false,
    );
  });
});

describe('the texts of the screen', () => {
  it.each([
    ['fr', fr],
    ['en', en],
    ['ar', ar],
  ])('has every action, confirmation, filter and error in %s', (_language, texts) => {
    const providers = texts.admin.providers;
    for (const key of ['approve', 'reinstate', 'reject', 'suspend'] as const) {
      expect(providers.actions[key]).not.toBe('');
      expect(providers.confirm[key].title).not.toBe('');
      expect(providers.done[key]).toContain('{{name}}');
    }
    for (const status of ['PENDING', 'APPROVED', 'SUSPENDED'] as const) {
      expect(providers.filters[status]).not.toBe('');
      expect(providers.empty[status]).not.toBe('');
    }
    expect(providers.errors.emailNotVerified).not.toBe('');
  });
});
