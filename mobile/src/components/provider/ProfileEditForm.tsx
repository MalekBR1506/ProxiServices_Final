import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Chip, ErrorState, LoadingState, Select, TextField } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { BioField } from './BioField';
import type { ProviderProfile } from './profile';
import { categoryLabel } from './profile';
import { DELEGATION_OPTIONS, editStrings } from './profile-edit';
import { formatCoordinates, fromParams, locationStrings, toParams } from './location';
import { tradeRequestStrings } from './trade-requests';
import { TradeRequestSheet } from './TradeRequestSheet';
import { useCategories } from './useCategories';
import { useProfileEditForm } from './useProfileEditForm';

// The fields of the edit form: bio, phone, delegation, categories. `onSaved` runs after a save,
// `onCancel` when the provider gives up.
export function ProfileEditForm({
  profile,
  onSaved,
  onCancel,
}: Readonly<{ profile: ProviderProfile; onSaved: () => void; onCancel: () => void }>) {
  const { colors, typography, spacing, textField } = useTheme();
  const form = useProfileEditForm(profile, onSaved);
  const categories = useCategories();
  const router = useRouter();
  const [otherOpen, setOtherOpen] = useState(false);
  // Goes up at each opening: the form of the sheet starts again.
  const [otherId, setOtherId] = useState(0);
  // The point chosen on the map screen comes back here as route params.
  const { lat, lng } = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const { setLocation } = form;

  useEffect(() => {
    const picked = fromParams(lat, lng);
    if (picked !== null) setLocation(picked);
  }, [lat, lng, setLocation]);

  const openOther = () => {
    setOtherId((current) => current + 1);
    setOtherOpen(true);
  };

  const openMap = () => {
    const params = form.values.location ? toParams(form.values.location) : {};
    router.push({
      pathname: '/pick-location',
      params: { ...params, delegation: form.values.delegation ?? '' },
    });
  };

  return (
    <View style={{ gap: spacing.xl }}>
      <BioField value={form.values.bio} onChangeText={form.setBio} error={form.errors.bio} />

      <TextField
        label={editStrings.phoneLabel}
        prefix="+216"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        leftIcon="phone"
        value={form.values.phone}
        onChangeText={form.setPhone}
        error={form.errors.phone}
        maxLength={16}
      />

      <Select
        label={editStrings.delegationLabel}
        leftIcon="map-pin"
        options={DELEGATION_OPTIONS}
        value={form.values.delegation}
        onValueChange={form.setDelegation}
        placeholder={editStrings.delegationPlaceholder}
        sheetTitle={editStrings.delegationSheetTitle}
        closeLabel={editStrings.close}
        error={form.errors.delegation}
      />

      <View style={{ gap: textField.labelGap }}>
        <Text
          accessibilityRole="header"
          style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
        >
          {editStrings.categoriesLabel}
        </Text>
        {categories.state.status === 'loading' ? (
          <LoadingState variant="skeleton" rows={1} label={editStrings.categoriesLoading} />
        ) : null}
        {categories.state.status === 'error' ? (
          <ErrorState
            title={editStrings.categoriesErrorTitle}
            message={categories.state.message}
            onRetry={categories.retry}
          />
        ) : null}
        {categories.state.status === 'ready' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {categories.state.categories.map((category) => (
              <Chip
                key={category.id}
                label={categoryLabel(category)}
                selected={form.values.categoryIds.includes(category.id)}
                onPress={() => form.toggleCategory(category.id)}
              />
            ))}
            <Chip icon="plus" label={tradeRequestStrings.other} onPress={openOther} />
          </View>
        ) : null}
        {form.errors.categoryIds ? (
          <View
            accessibilityRole="alert"
            style={{ flexDirection: 'row', alignItems: 'center', gap: textField.errorGap }}
          >
            <Feather name="alert-triangle" size={spacing.lg} color={colors.error} />
            <Text
              style={[
                typography.small,
                { fontSize: textField.errorFontSize, color: colors.error, flexShrink: 1 },
              ]}
            >
              {form.errors.categoryIds}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: textField.labelGap }}>
        <Button
          label={locationStrings.button}
          variant="secondary"
          icon="map-pin"
          onPress={openMap}
        />
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.small, { color: colors.textMuted }]}
        >
          {form.values.location
            ? `${locationStrings.chosen} : ${formatCoordinates(form.values.location)}`
            : locationStrings.none}
        </Text>
        {form.errors.location ? (
          <Text accessibilityRole="alert" style={[typography.small, { color: colors.error }]}>
            {form.errors.location}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <FormError message={form.formError ?? undefined} />
        <Button label={editStrings.save} loading={form.busy} onPress={form.save} />
        <Button
          label={editStrings.cancel}
          variant="ghost"
          disabled={form.busy}
          onPress={onCancel}
        />
      </View>
      <TradeRequestSheet visible={otherOpen} openId={otherId} onClose={() => setOtherOpen(false)} />
    </View>
  );
}
