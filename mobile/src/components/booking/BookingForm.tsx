import { Text, View } from 'react-native';

import type { ProviderStrings } from '@/components/provider/strings';
import { Avatar, Badge, Button, Card, Select, TextField } from '@/components/ui';
import type { AppLocale } from '@/lib/locale';
import type { PublicProvider } from '@/lib/providers';
import { useTheme } from '@/lib/theme';

import { BookingSummary } from './BookingSummary';
import { DayCalendar } from './DayCalendar';
import {
  ADDRESS_MAX,
  askedCategory,
  DESCRIPTION_MAX,
  initialDescription,
  initialServiceId,
  initialSlot,
} from './form';
import { SlotPicker } from './SlotPicker';
import { errorText, formatDay, formatTime, type BookingStrings } from './strings';
import { TextArea } from './TextArea';
import { UrgentSwitch } from './UrgentSwitch';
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
  locale,
  strings,
  providerStrings,
}: Readonly<{
  provider: PublicProvider;
  askedServiceId: string;
  askedDescription: string;
  askedCategorySlug: string;
  askedSlot: string;
  locale: AppLocale;
  strings: BookingStrings;
  providerStrings: ProviderStrings;
}>) {
  const { colors, typography, spacing, auth } = useTheme();
  const form = useBookingForm(
    provider.id,
    {
      serviceId: initialServiceId(askedServiceId, provider.services),
      description: initialDescription(askedDescription),
      slot: initialSlot(askedSlot, new Date()),
    },
    strings,
  );

  const category = askedCategory(askedCategorySlug, provider.categories);
  const service = provider.services.find((item) => item.id === form.serviceId);
  const trade = provider.categories.map(providerStrings.categoryName).join(' · ');
  const where = [trade, provider.delegation].filter(Boolean).join(' · ');
  const rating =
    provider.ratingCount > 0
      ? `★ ${providerStrings.rating(provider.ratingAvg)} (${provider.ratingCount})`
      : '';
  if (form.reviewing && (form.urgent || (form.day && form.time))) {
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
            value:
              form.urgent || !form.day || !form.time
                ? strings.asapSummary
                : `${formatDay(form.day, locale)} · ${formatTime(form.time)}`,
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

      <UrgentSwitch
        label={strings.urgent}
        hint={strings.urgentHint}
        value={form.urgent}
        disabled={!form.urgentOpen && !form.urgent}
        error={
          form.errors.urgent || form.serverErrors.urgent || !form.urgentOpen
            ? strings.urgentClosed
            : undefined
        }
        onChange={form.setUrgent}
      />

      {form.urgent ? (
        <Card>
          <Text accessibilityRole="text" style={[typography.bodyStrong, { color: colors.text }]}>
            {strings.asap}
          </Text>
        </Card>
      ) : (
        <>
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
        </>
      )}

      <TextField
        label={strings.address}
        placeholder={strings.addressPlaceholder}
        leftIcon="map-pin"
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        maxLength={ADDRESS_MAX}
        value={form.address}
        onChangeText={form.setAddress}
        error={errorText(strings, 'address', form.errors.address, form.serverErrors.address)}
      />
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
