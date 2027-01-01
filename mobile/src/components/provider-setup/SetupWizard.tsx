import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { ChangePhotoButton } from '@/components/account/ChangePhotoButton';
import { AvailabilitySection } from '@/components/provider/AvailabilitySection';
import { BioField } from '@/components/provider/BioField';
import { ServicesSection } from '@/components/provider/ServicesSection';
import { fetchAvailability, loadErrorMessage } from '@/components/provider/calendar';
import type { ProviderProfile } from '@/components/provider/profile';
import {
  DELEGATION_OPTIONS,
  buildUpdateBody,
  describeUpdateFailure,
  hasBody,
  updateProviderProfile,
  validateEdit,
  valuesFromProfile,
  type EditValues,
} from '@/components/provider/profile-edit';
import { useCategories } from '@/components/provider/useCategories';
import { useRemote } from '@/components/provider/useRemote';
import { useServices } from '@/components/provider/useServices';
import { Button, Chip, EmptyState, ErrorState, LoadingState, Select } from '@/components/ui';
import {
  canContinue,
  canSkip,
  emptyHintKey,
  firstMissingRequired,
  isLastStep,
  nextStep,
  openingStep,
  previousStep,
  progressBody,
  STEP_TEXT_KEY,
  stepOnlyBody,
  type SetupFacts,
  type SetupStep,
  type SetupView,
} from '@/lib/provider-setup';
import { useTheme } from '@/lib/theme';

import { SetupProgress } from './SetupProgress';

type Props = Readonly<{
  initial: SetupView;
  // Edit one step on its own (opened from the profile checklist): "Enregistrer" saves it and closes.
  startAt?: SetupStep | null;
  onCancel?: () => void;
  profile: ProviderProfile;
  save: (body: object) => Promise<SetupView>;
  onFinished: () => void;
}>;

// The five steps of the set-up of a new provider: trades, zone, hours (required), photo and
// presentation, services and prices (optional, "Passer"). Every "Continuer" saves the data of the step
// (PUT /api/provider/profile when something changed) and the progress (PATCH /api/provider/setup), so
// closing the app and coming back opens at the same step.
export function SetupWizard({
  initial,
  startAt = null,
  onCancel,
  profile,
  save,
  onFinished,
}: Props) {
  const single = startAt !== null;
  const { t, i18n } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const [step, setStep] = useState<SetupStep>(() => startAt ?? openingStep(initial));
  const [base, setBase] = useState<EditValues>(() => valuesFromProfile(profile));
  const [values, setValues] = useState<EditValues>(base);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const categories = useCategories();
  const availability = useRemote(fetchAvailability, loadErrorMessage);
  const services = useServices();

  const intervals = availability.state.status === 'ready' ? availability.state.data : [];
  const facts: SetupFacts = {
    categoryCount: values.categoryIds.length,
    delegation: values.delegation,
    intervalCount: intervals.length,
    bioTooLong: validateEdit(base, values).bio !== undefined,
  };
  const hint = emptyHintKey(step, {
    delegation: values.delegation,
    availabilityReady: availability.state.status === 'ready',
    intervalCount: intervals.length,
    bio: values.bio,
    servicesReady: services.state.status === 'ready',
    serviceCount: services.state.status === 'ready' ? services.state.services.length : 0,
  });
  const allowed = canContinue(step, facts) && !busy;
  const previous = single ? null : previousStep(step);

  const goTo = (target: SetupStep) => {
    setError(null);
    setFieldError(null);
    setStep(target);
  };

  const afterSave = (view: SetupView) => {
    if (single) {
      onFinished();
      return;
    }
    const following = nextStep(step);
    if (following !== null) {
      goTo(following);
      return;
    }
    const missing = firstMissingRequired(view);
    if (missing === null) onFinished();
    else goTo(missing);
  };

  const onContinue = async () => {
    Keyboard.dismiss();
    setError(null);
    setFieldError(null);
    const problems = validateEdit(base, values);
    const problem = problems.bio ?? problems.delegation ?? problems.categoryIds ?? null;
    if (problem !== null) {
      setFieldError(problem);
      return;
    }
    setBusy(true);
    try {
      const body = buildUpdateBody(base, values);
      if (hasBody(body)) {
        await updateProviderProfile(body);
        setBase(values);
      }
      afterSave(await save(progressBody(step, 'DONE')));
    } catch (failure) {
      const failed = describeUpdateFailure(failure);
      const first = Object.values(failed.fields)[0];
      setError(first ?? failed.form ?? t('providerSetup.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const onSkip = async () => {
    setBusy(true);
    setError(null);
    try {
      afterSave(await save(progressBody(step, 'SKIPPED')));
    } catch {
      setError(t('providerSetup.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const onBack = () => {
    if (previous === null) return;
    // The saved step follows the provider back; if this fails the wizard still goes back.
    save(stepOnlyBody(previous)).catch(() => undefined);
    goTo(previous);
  };

  let continueLabel = t('providerSetup.continue');
  if (single) continueLabel = t('providerSetup.save');
  else if (isLastStep(step)) continueLabel = t('providerSetup.finish');

  const language = i18n.language.slice(0, 2);
  const categoryName = (item: { nameFr: string; nameAr: string; nameEn: string }) => {
    if (language === 'ar') return item.nameAr;
    if (language === 'en') return item.nameEn;
    return item.nameFr;
  };

  return (
    <View style={{ gap: spacing.xl }}>
      {single ? null : <SetupProgress step={step} />}

      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
          {t(`providerSetup.${STEP_TEXT_KEY[step]}.title`)}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {t(`providerSetup.${STEP_TEXT_KEY[step]}.lead`)}
          {canSkip(step) ? ` ${t('providerSetup.optional')}` : ''}
        </Text>
      </View>

      {step === 'TRADES' ? (
        <View style={{ gap: spacing.md }}>
          {categories.state.status === 'loading' ? (
            <LoadingState variant="skeleton" rows={1} label={t('providerSetup.loading')} />
          ) : null}
          {categories.state.status === 'error' ? (
            <ErrorState
              title={t('providerSetup.trades.errorTitle')}
              message={categories.state.message}
              onRetry={categories.retry}
            />
          ) : null}
          {categories.state.status === 'ready' && categories.state.categories.length === 0 ? (
            <EmptyState
              icon="tool"
              title={t('providerSetup.trades.emptyTitle')}
              message={t('providerSetup.trades.emptyMessage')}
              actionLabel={t('providerSetup.retry')}
              onAction={categories.retry}
            />
          ) : null}
          {categories.state.status === 'ready' && categories.state.categories.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {categories.state.categories.map((category) => {
                const selected = values.categoryIds.includes(category.id);
                return (
                  <Chip
                    key={category.id}
                    label={categoryName(category)}
                    selected={selected}
                    onPress={() =>
                      setValues((current) => ({
                        ...current,
                        categoryIds: selected
                          ? current.categoryIds.filter((id) => id !== category.id)
                          : [...current.categoryIds, category.id],
                      }))
                    }
                  />
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {step === 'ZONE' ? (
        <Select
          label={t('providerSetup.zone.label')}
          leftIcon="map-pin"
          options={DELEGATION_OPTIONS}
          value={values.delegation}
          onValueChange={(delegation) => setValues((current) => ({ ...current, delegation }))}
          placeholder={t('providerSetup.zone.placeholder')}
          sheetTitle={t('providerSetup.zone.sheetTitle')}
          closeLabel={t('providerSetup.close')}
        />
      ) : null}

      {step === 'AVAILABILITY' ? <AvailabilitySection availability={availability} /> : null}

      {step === 'PHOTO_BIO' ? (
        <View style={{ gap: spacing.lg }}>
          <ChangePhotoButton />
          <BioField
            value={values.bio}
            onChangeText={(bio) => setValues((current) => ({ ...current, bio }))}
          />
        </View>
      ) : null}

      {step === 'SERVICES_PRICES' ? <ServicesSection services={services} /> : null}

      {fieldError !== null ? <FormError message={fieldError} /> : null}
      {error !== null ? <FormError message={error} /> : null}
      {hint !== null ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.small, { color: colors.textMuted }]}
        >
          {t(`providerSetup.${hint}`)}
        </Text>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <Button
          variant="action"
          label={continueLabel}
          loading={busy}
          disabled={!allowed}
          onPress={onContinue}
        />
        {canSkip(step) ? (
          <Button
            variant="secondary"
            label={t('providerSetup.skip')}
            disabled={busy}
            onPress={onSkip}
          />
        ) : null}
        {single && onCancel ? (
          <Button
            variant="ghost"
            label={t('providerSetup.cancel')}
            disabled={busy}
            onPress={onCancel}
          />
        ) : null}
        {previous !== null ? (
          <Button
            variant="ghost"
            label={t('providerSetup.back')}
            disabled={busy}
            onPress={onBack}
          />
        ) : null}
      </View>
    </View>
  );
}
