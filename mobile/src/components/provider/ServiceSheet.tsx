import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, ScrollView, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Select, Sheet, TextField } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { useAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import type { ProfileCategory } from './profile';
import { categoryLabel } from './profile';
import { serviceKeys, type ProviderService } from './services';
import { useServiceForm } from './useServiceForm';

// The height of the keyboard while it is open, so the sheet can leave room for it.
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(show, (event) => setHeight(event.endCoordinates.height));
    const onHide = Keyboard.addListener(hide, () => setHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);
  return height;
}

// The add / edit form in a bottom sheet. `service` null = a new service. The form is rebuilt each time
// the sheet opens (`openId` is the key of the content), so it never keeps what was typed before.
export function ServiceSheet({
  visible,
  openId,
  service,
  categories,
  onClose,
  onSaved,
}: Readonly<{
  visible: boolean;
  openId: number;
  service: ProviderService | null;
  categories: readonly ProfileCategory[];
  onClose: () => void;
  onSaved: (saved: ProviderService, created: boolean) => void;
}>) {
  const { t } = useTranslation();
  const serviceTexts = textsWith(t, serviceKeys);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={service ? serviceTexts.editTitle : serviceTexts.addTitle}
      closeLabel={serviceTexts.close}
    >
      <ServiceForm
        key={openId}
        service={service}
        categories={categories}
        onCancel={onClose}
        onSaved={onSaved}
      />
    </Sheet>
  );
}

function ServiceForm({
  service,
  categories,
  onCancel,
  onSaved,
}: Readonly<{
  service: ProviderService | null;
  categories: readonly ProfileCategory[];
  onCancel: () => void;
  onSaved: (saved: ProviderService, created: boolean) => void;
}>) {
  const { t } = useTranslation();
  const serviceTexts = textsWith(t, serviceKeys);
  const locale = useAppLocale();
  const { spacing } = useTheme();
  const form = useServiceForm(service, onSaved);
  const keyboardHeight = useKeyboardHeight();

  const options = categories.map((category) => ({
    value: category.id,
    label: categoryLabel(category, locale),
  }));

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg + keyboardHeight }}
    >
      <TextField
        label={serviceTexts.titleLabel}
        placeholder={serviceTexts.titlePlaceholder}
        value={form.values.title}
        onChangeText={(text) => form.set('title', text)}
        error={form.errors.title}
        maxLength={120}
      />
      <Select
        label={serviceTexts.categoryLabel}
        options={options}
        value={form.values.categoryId}
        onValueChange={(id) => form.set('categoryId', id)}
        placeholder={serviceTexts.categoryPlaceholder}
        sheetTitle={serviceTexts.categorySheetTitle}
        closeLabel={serviceTexts.close}
        error={form.errors.categoryId}
        disabled={categories.length === 0}
      />
      <TextField
        label={serviceTexts.descriptionLabel}
        placeholder={serviceTexts.descriptionPlaceholder}
        value={form.values.description}
        onChangeText={(text) => form.set('description', text)}
        error={form.errors.description}
      />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <TextField
          containerStyle={{ flex: 1 }}
          label={serviceTexts.priceMinLabel}
          keyboardType="decimal-pad"
          placeholder="40"
          value={form.values.priceMin}
          onChangeText={(text) => form.set('priceMin', text)}
          error={form.errors.priceMin}
          maxLength={11}
        />
        <TextField
          containerStyle={{ flex: 1 }}
          label={serviceTexts.priceMaxLabel}
          keyboardType="decimal-pad"
          placeholder="80"
          value={form.values.priceMax}
          onChangeText={(text) => form.set('priceMax', text)}
          error={form.errors.priceMax}
          maxLength={11}
        />
      </View>
      <TextField
        label={serviceTexts.durationLabel}
        keyboardType="number-pad"
        placeholder="60"
        value={form.values.duration}
        onChangeText={(text) => form.set('duration', text)}
        error={form.errors.duration}
        maxLength={9}
      />
      <View style={{ gap: spacing.md }}>
        <FormError message={form.formError ?? undefined} />
        <Button label={serviceTexts.save} loading={form.busy} onPress={form.save} />
        <Button
          label={serviceTexts.cancel}
          variant="ghost"
          disabled={form.busy}
          onPress={onCancel}
        />
      </View>
    </ScrollView>
  );
}
