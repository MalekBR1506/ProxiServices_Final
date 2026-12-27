import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import type { ProviderStrings } from '@/components/provider/strings';
import { Avatar, Badge, Button, Card, Select, TextField } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import type { PublicProvider } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import { BookingSummary } from './BookingSummary';
import { DayCalendar } from './DayCalendar';
import { FieldError } from './FieldError';
import {
  askedCategory,
  DETAILS_MAX,
  DESCRIPTION_MAX,
  initialDescription,
  initialServiceId,
  initialSlot,
} from './form';
import { SlotPicker } from './SlotPicker';
import { errorText, formatDay, formatTime, type BookingStrings } from './strings';
import { TextArea } from './TextArea';
import { useBookingForm } from './useBookingForm';

// The booking form of one provider (docs/design/screens/06-booking-sheet.png): who is booked, the
// service, the day and the time, the address, the problem, then the price and "Continuer", which
// opens the summary (BookingSummary).
export function BookingForm({
  provider,
  askedServiceId,
  askedDescription,
  askedCategorySlug,
  askedSlot,
  pickedAddress,
  pickedAt,
  locale,
  strings,
  providerStrings,
}: Readonly<{
  provider: PublicProvider;
  askedServiceId: string;
  askedDescription: string;
  askedCategorySlug: string;
  askedSlot: string;
  // The address chosen on the map, and when (the route params): see useBookingForm.
  pickedAddress: string;
  pickedAt: string;
  locale: AppLocale;
  strings: BookingStrings;
  providerStrings: ProviderStrings;
}>) {
  const { colors, typography, spacing, radius, auth } = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const form = useBookingForm(
    provider.id,
    {
      serviceId: initialServiceId(askedServiceId, provider.services),
      description: initialDescription(askedDescription),
      slot: initialSlot(askedSlot, new Date()),
      picked: { address: pickedAddress, at: pickedAt },
    },
    strings,
  );

  // Opens the map screen; with `locate` it starts "Ma position" at once.
  const openMap = (locate: boolean) =>
    router.push({
      pathname: '/pick-address',
      params: { providerId: provider.id, ...(locate ? { locate: '1' } : {}) },
    });

  const category = askedCategory(askedCategorySlug, provider.categories);
  const service = provider.services.find((item) => item.id === form.serviceId);
  const trade = provider.categories.map(providerStrings.categoryName).join(' · ');
  const where = [trade, provider.delegation].filter(Boolean).join(' · ');
  const rating =
    provider.ratingCount > 0
      ? `★ ${providerStrings.rating(provider.ratingAvg)} (${provider.ratingCount})`
      : '';
  if (form.reviewing && form.day && form.time) {
    return (
      <BookingSummary
        rows={[
          { label: strings.provider, value: provider.name },
          {
            label: strings.service,
            value: service
              ? `${service.title} · ${providerStrings.price(service)}`
              : strings.noService,
          },
          {
            label: strings.when,
            value: `${formatDay(form.day, locale)} · ${formatTime(form.time)}`,
          },
          { label: strings.address, value: form.address.trim() },
          { label: strings.problem, value: form.description.trim() },
        ]}
        strings={strings}
        sending={form.sending}
        sent={form.sent}
        onConfirm={form.confirm}
        onEdit={form.edit}
      />
    );
  }

  return (
    <View style={{ gap: auth.fieldGap }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {strings.title(provider.name.split(' ')[0])}
      </Text>
      {category ? <Badge variant="trade" label={providerStrings.categoryName(category)} /> : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={provider.name} size="lg" />
          <View style={{ flex: 1, gap: auth.titleGap / 2 }}>
            <Text style={[typography.heading, { color: colors.text }]}>{provider.name}</Text>
            {where ? (
              <Text style={[typography.small, { color: colors.textMuted }]}>{where}</Text>
            ) : null}
            {rating ? (
              <Text style={[typography.small, { color: colors.textMuted }]}>{rating}</Text>
            ) : null}
          </View>
        </View>
      </Card>

      <Select
        label={strings.service}
        placeholder={strings.servicePlaceholder}
        closeLabel={strings.close}
        value={form.serviceId}
        onValueChange={form.setServiceId}
        error={form.serverErrors.serviceId ? strings.errors.service : undefined}
        options={[
          { value: '', label: strings.noService },
          ...provider.services.map((item) => ({
            value: item.id,
            label: item.title,
            description: providerStrings.price(item),
          })),
        ]}
      />

      <DayCalendar
        label={strings.day}
        value={form.day}
        locale={locale}
        error={errorText(strings, 'day', form.errors.day, form.serverErrors.day)}
        onChange={form.setDay}
      />
      <SlotPicker
        label={strings.time}
        hint={strings.pickDay}
        day={form.day}
        value={form.time}
        taken={form.taken}
        takenLabel={strings.taken}
        error={errorText(strings, 'time', form.errors.time, form.serverErrors.time)}
        onChange={form.setTime}
      />

      <View style={{ gap: spacing.md }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{strings.address}</Text>
        {form.place === '' ? null : (
          <View
            accessible
            accessibilityLabel={`${t('bookingAddress.chosen')} : ${form.place}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.input,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
            }}
          >
            <Feather name="map-pin" size={20} color={colors.primary} />
            <Text style={[typography.body, { flex: 1, color: colors.text, textAlign: 'auto' }]}>
              {form.place}
            </Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button
              label={t('bookingAddress.locate')}
              variant="secondary"
              icon="crosshair"
              onPress={() => openMap(true)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label={t('bookingAddress.button')}
              variant="secondary"
              icon="map"
              onPress={() => openMap(false)}
            />
          </View>
        </View>
        <FieldError
          message={errorText(strings, 'address', form.errors.address, form.serverErrors.address)}
        />
        <TextField
          label={t('bookingAddress.details')}
          placeholder={t('bookingAddress.detailsPlaceholder')}
          leftIcon="home"
          maxLength={DETAILS_MAX}
          value={form.details}
          onChangeText={form.setDetails}
        />
      </View>
      <TextArea
        label={strings.description}
        placeholder={strings.descriptionPlaceholder}
        maxLength={DESCRIPTION_MAX}
        value={form.description}
        onChangeText={form.setDescription}
        error={errorText(
          strings,
          'description',
          form.errors.description,
          form.serverErrors.description,
        )}
      />

      {service ? (
        <View accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
          <Text style={[typography.body, { flex: 1, color: colors.textMuted }]}>
            {service.title}
          </Text>
          <Text style={[typography.heading, { color: colors.text }]}>
            {providerStrings.price(service)}
          </Text>
        </View>
      ) : null}
      <Button label={strings.next} variant="action" onPress={form.review} />
    </View>
  );
}
