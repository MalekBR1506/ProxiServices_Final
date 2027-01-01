import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ProfileChecklist } from '@/components/provider-setup/ProfileChecklist';
import { SetupWizard } from '@/components/provider-setup/SetupWizard';
import { useProviderSetup } from '@/components/provider-setup/useProviderSetup';
import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { Button, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import { needsWizard, stepFromParam, type SetupView } from '@/lib/provider-setup';
import { useTheme } from '@/lib/theme';

// The set-up wizard of a provider (M23). It lives in (app)/ like every screen that is not a tab, so
// the role is checked here: only a provider stays. The root layout sends a provider here until the
// three required steps are done (components/provider-setup/useSetupGate.ts).
export default function ProviderSetupScreen() {
  const { user } = useAuth();
  if (user?.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <ProviderSetup />;
}

function ProviderSetup() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { step } = useLocalSearchParams<{ step?: string }>();
  const startAt = stepFromParam(step);
  const setup = useProviderSetup();
  const profile = useProviderProfile();

  const failed = setup.state.status === 'error' || profile.state.status === 'error';
  const retry = () => {
    setup.retry();
    profile.retry();
  };

  return (
    <Screen contentStyle={{ gap: spacing.xl, paddingBottom: spacing.xxxl }}>
      {failed ? (
        <ErrorState
          title={t('providerSetup.errorTitle')}
          message={t('providerSetup.errorMessage')}
          onRetry={retry}
        />
      ) : null}
      {!failed && !(setup.state.status === 'ready' && profile.state.status === 'ready') ? (
        <LoadingState variant="skeleton" rows={3} label={t('providerSetup.loading')} />
      ) : null}
      {setup.state.status === 'ready' && profile.state.status === 'ready' ? (
        <Loaded
          setupView={setup.state.setup}
          startAt={startAt}
          profile={profile.state.profile}
          save={setup.save}
        />
      ) : null}
    </Screen>
  );
}

// Decides once, when it opens: a provider who is already set up does not see the wizard. The view is
// kept in state so the wizard does not close itself when the last required step is saved.
function Loaded({
  setupView,
  startAt,
  profile,
  save,
}: Readonly<{
  setupView: SetupView;
  startAt: ReturnType<typeof stepFromParam>;
  profile: Parameters<typeof SetupWizard>[0]['profile'];
  save: (body: object) => Promise<SetupView>;
}>) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const [initial] = useState(setupView);

  // A provider who is set up sees the checklist (what is filled, what is missing). Tapping a line comes
  // back here with ?step=..., which opens that one step.
  if (startAt === null && !needsWizard(initial)) return <ChecklistScreen />;

  const onFinished = () => {
    if (startAt !== null) {
      toast.show(t('providerSetup.saved'), 'success');
      router.back();
      return;
    }
    toast.show(t('providerSetup.ready'), 'success');
    router.replace('/requests');
  };
  return (
    <SetupWizard
      initial={initial}
      startAt={startAt}
      onCancel={() => router.back()}
      profile={profile}
      save={save}
      onFinished={onFinished}
    />
  );
}

function ChecklistScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: spacing.xl }}>
      <ProfileChecklist />
      <Button
        variant="secondary"
        label={t('providerSetup.close')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/requests'))}
      />
    </View>
  );
}
