import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Badge, Button, Card, type BadgeVariant } from '@/components/ui';
import {
  actionKey,
  actionsFor,
  categoryName,
  type AdminProvider,
  type ProviderAction,
  type ProviderStatus,
} from '@/lib/admin-providers';
import { currentLanguage, formatDate, formatNumber } from '@/lib/format';
import { useTheme } from '@/lib/theme';

const STATUS_VARIANT: Record<ProviderStatus, BadgeVariant> = {
  PENDING: 'warning',
  APPROVED: 'good',
  SUSPENDED: 'critical',
};

// One provider of the admin list: who it is, how to reach them, the trades and the services, when the
// account was made, the status, and the buttons of the actions its status allows. `busy` is true while
// a change of this provider is being sent: its buttons wait.
export function ProviderAdminRow({
  provider,
  busy,
  onAction,
}: Readonly<{
  provider: AdminProvider;
  busy: boolean;
  onAction: (provider: AdminProvider, action: ProviderAction) => void;
}>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const language = currentLanguage();
  const trades = provider.categories.map((category) => categoryName(category, language)).join(', ');
  const place = [provider.delegation, trades].filter((part) => part !== '').join(' · ');

  return (
    <Card testID={`provider-${provider.id}`}>
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          <Text
            style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}
            accessibilityRole="header"
          >
            {provider.name}
          </Text>
          <Badge
            label={t(`admin.providers.status.${provider.status}`)}
            variant={STATUS_VARIANT[provider.status]}
          />
        </View>
        <Text selectable style={[typography.small, { color: colors.textMuted }]}>
          {provider.email}
        </Text>
        {provider.phone ? (
          <Text
            selectable
            style={[typography.small, { color: colors.textMuted, writingDirection: 'ltr' }]}
          >
            {provider.phone}
          </Text>
        ) : null}
        {place !== '' ? (
          <Text style={[typography.small, { color: colors.text }]}>{place}</Text>
        ) : null}
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {t('admin.providers.services', {
            count: provider.servicesCount,
            value: formatNumber(provider.servicesCount),
          })}
          {' · '}
          {t('admin.providers.registered', { date: formatDate(provider.registeredAt, language) })}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {actionsFor(provider.status).map((action) => {
            const label = t(`admin.providers.actions.${actionKey(action, provider.status)}`);
            return (
              <Button
                key={action}
                label={label}
                accessibilityLabel={`${label}: ${provider.name}`}
                variant={action === 'approve' ? 'primary' : 'ghost'}
                icon={action === 'approve' ? 'check' : 'slash'}
                size="sm"
                loading={busy}
                disabled={busy}
                onPress={() => onAction(provider, action)}
              />
            );
          })}
        </View>
      </View>
    </Card>
  );
}
