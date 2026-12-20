import type { TFunction } from 'i18next';

import type { Role } from '@/lib/session';

import type { TabConfig } from './RoleTabs';

// The tabs of each role. The titles come from the dictionary (src/i18n), in the language of the phone;
// `name` is the file of the screen in its group, and never changes with the language.
export function tabsFor(role: Role, t: TFunction): readonly TabConfig[] {
  switch (role) {
    case 'CLIENT':
      return [
        { name: 'home', title: t('tabs.client.home'), icon: 'home' },
        { name: 'search', title: t('tabs.client.search'), icon: 'search' },
        { name: 'bookings', title: t('tabs.client.bookings'), icon: 'calendar' },
        { name: 'profile', title: t('tabs.client.profile'), icon: 'user' },
      ];
    case 'PROVIDER':
      return [
        { name: 'requests', title: t('tabs.provider.requests'), icon: 'inbox' },
        { name: 'agenda', title: t('tabs.provider.agenda'), icon: 'calendar' },
        { name: 'services', title: t('tabs.provider.services'), icon: 'tool' },
        { name: 'account', title: t('tabs.provider.account'), icon: 'user' },
      ];
    case 'ADMIN':
      return [
        { name: 'overview', title: t('tabs.admin.overview'), icon: 'grid' },
        { name: 'providers', title: t('tabs.admin.providers'), icon: 'users' },
        { name: 'reports', title: t('tabs.admin.reports'), icon: 'flag' },
      ];
  }
}
