import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Chip, ErrorState, LoadingState, Select, TextField } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { BioField } from './BioField';
import type { ProviderProfile } from './profile';
import { categoryLabel } from './profile';
import { DELEGATION_OPTIONS, editStrings } from './profile-edit';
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
    </View>
  );
}
