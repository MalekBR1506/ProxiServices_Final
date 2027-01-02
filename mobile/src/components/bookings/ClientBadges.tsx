import { useTranslation } from 'react-i18next';

import { BadgeRow, badgeLabels } from '@/components/badges/BadgeRow';
import { readClientBadges } from '@/lib/badges';
import { useTheme } from '@/lib/theme';

// The badges of the client on a request card of the provider ("Client fiable", "Membre depuis 2026"...),
// computed by the server (docs/api-contract.md, "Badges"). It sits under the tappable top of the card,
// not inside it: a screen reader reads it as one stop after the card ("Badges du client : …"). Nothing
// when there is none.
export function ClientBadges({ badges }: Readonly<{ badges: unknown }>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const list = readClientBadges(badges);
  if (list.length === 0) return null;

  return (
    <BadgeRow
      badges={list}
      testID="client-badges"
      label={t('badges.clientBadges', { list: badgeLabels(t, list).join(', ') })}
      style={{ marginTop: spacing.md }}
    />
  );
}
