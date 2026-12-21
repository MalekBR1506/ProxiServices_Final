import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Avatar, Badge, Button, Card, ErrorState, LoadingState } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { useAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { bioText, categoryLabel, profileKeys, type ProviderProfile } from './profile';
import { editKeys } from './profile-edit';
import { RefreshNotice } from './RefreshNotice';
import type { ProviderProfileHook } from './useProviderProfile';

// The profile of the provider on the Profil tab: avatar with the initials, name, delegation, bio and
// the categories as badges. Loaded from GET /api/provider/profile, with a loading state and an error
// state with a retry button. The hook is called by the screen (it needs the pull to refresh of the
// Screen); after a failed pull the card stays and a line above it says why.
export function ProfileSection({ profile }: Readonly<{ profile: ProviderProfileHook }>) {
  const { t } = useTranslation();
  const profileTexts = textsWith(t, profileKeys);
  const { state, retry, notice } = profile;
  const { spacing } = useTheme();

  if (state.status === 'loading') {
    return <LoadingState variant="skeleton" rows={2} label={profileTexts.loading} />;
  }
  if (state.status === 'error') {
    return <ErrorState title={profileTexts.errorTitle} message={state.message} onRetry={retry} />;
  }
  return (
    <View style={{ gap: spacing.md }}>
      <RefreshNotice message={notice} />
      <ProfileCard profile={state.profile} />
    </View>
  );
}

function ProfileCard({ profile }: Readonly<{ profile: ProviderProfile }>) {
  const { t } = useTranslation();
  const profileTexts = textsWith(t, profileKeys);
  const editTexts = textsWith(t, editKeys);
  const locale = useAppLocale();
  const router = useRouter();
  const { colors, typography, spacing } = useTheme();
  const bio = bioText(profile);

  return (
    <Card testID="provider-profile">
      <View style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={profile.name} size="lg" />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text numberOfLines={2} style={[typography.heading, { color: colors.text }]}>
              {profile.name}
            </Text>
            <View
              accessible
              accessibilityLabel={t('provider.profile.delegationA11y', {
                delegation: profile.delegation,
              })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
            >
              <Feather name="map-pin" size={16} color={colors.textMuted} />
              <Text style={[typography.small, { color: colors.textMuted, flexShrink: 1 }]}>
                {profile.delegation}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
            {profileTexts.bioTitle}
          </Text>
          <Text style={[typography.body, { color: bio ? colors.text : colors.textMuted }]}>
            {bio || profileTexts.emptyBio}
          </Text>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
            {profileTexts.categoriesTitle}
          </Text>
          {profile.categories.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {profile.categories.map((category) => (
                <Badge key={category.id} variant="trade" label={categoryLabel(category, locale)} />
              ))}
            </View>
          ) : (
            <Text style={[typography.body, { color: colors.textMuted }]}>
              {profileTexts.noCategories}
            </Text>
          )}
        </View>

        <Button
          label={editTexts.editButton}
          variant="secondary"
          icon="edit-2"
          onPress={() => router.push('/profile-edit')}
        />
      </View>
    </Card>
  );
}
