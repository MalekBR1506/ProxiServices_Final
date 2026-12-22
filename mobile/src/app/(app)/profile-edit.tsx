import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { ProfileEditForm } from '@/components/provider/ProfileEditForm';
import { profileKeys } from '@/components/provider/profile';
import { editKeys } from '@/components/provider/profile-edit';
import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { homeHref } from '@/lib/auth-routes';
import { useAuth } from '@/lib/auth';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Modifier mon profil": the edit form of the provider profile (PUT /api/provider/profile). It lives in
// (app)/ like every screen that is not a tab, so the role is checked here: only a provider stays.
export default function ProfileEditScreen() {
  const { user } = useAuth();
  if (user?.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <ProviderProfileEdit />;
}

function ProviderProfileEdit() {
  const { t } = useTranslation();
  const profileTexts = textsWith(t, profileKeys);
  const editTexts = textsWith(t, editKeys);
  const router = useRouter();
  const toast = useToast();
  const { colors, typography, spacing, radius } = useTheme();
  const { state, retry } = useProviderProfile();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'));
  const onSaved = () => {
    toast.show(editTexts.saved, 'success');
    goBack();
  };

  return (
    <Screen contentStyle={{ gap: spacing.xl, paddingBottom: spacing.xxxl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editTexts.back}
          hitSlop={spacing.sm}
          onPress={goBack}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {editTexts.title}
        </Text>
      </View>

      {state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={3} label={profileTexts.loading} />
      ) : null}
      {state.status === 'error' ? (
        <ErrorState title={profileTexts.errorTitle} message={state.message} onRetry={retry} />
      ) : null}
      {state.status === 'ready' ? (
        <ProfileEditForm profile={state.profile} onSaved={onSaved} onCancel={goBack} />
      ) : null}
    </Screen>
  );
}
