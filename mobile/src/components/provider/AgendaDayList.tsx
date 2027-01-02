import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Badge, Card, type BadgeVariant } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { hourText } from '@/lib/agenda';
import { useTheme } from '@/lib/theme';

import { agendaKeys, statusKeys, type AgendaBooking, type BookingStatus } from './agenda';

const STATUS_VARIANT: Record<
  BookingStatus,
  { variant: BadgeVariant; icon?: 'play' | 'check' | 'x' }
> = {
  PENDING: { variant: 'warning' },
  ACCEPTED: { variant: 'good' },
  DECLINED: { variant: 'critical' },
  IN_PROGRESS: { variant: 'trade', icon: 'play' },
  COMPLETED: { variant: 'neutral', icon: 'check' },
  CANCELLED: { variant: 'neutral', icon: 'x' },
};

// The bookings of the selected day, by hour: time, client, service and the status.
export function AgendaDayList({
  title,
  bookings,
  timeOff,
}: Readonly<{ title: string; bookings: readonly AgendaBooking[]; timeOff: boolean }>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, agendaKeys);
  const statusTexts = textsWith(t, statusKeys);
  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
        {title}
      </Text>
      {timeOff ? <Badge label={texts.timeOffDay} icon="sun" /> : null}
      {bookings.length === 0 && !timeOff ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>{texts.noBooking}</Text>
      ) : null}
      {bookings.map((booking) => {
        const status = STATUS_VARIANT[booking.status];
        return (
          <Card key={booking.id} testID={`booking-${booking.id}`}>
            <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
              <Text style={[typography.heading, { color: colors.text }]}>
                {hourText(booking.scheduledAt)}
              </Text>
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>
                  {booking.clientName}
                </Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {booking.serviceTitle ?? texts.noService}
                </Text>
                {booking.clientPhone !== null ? (
                  <Text
                    accessibilityLabel={`${texts.phone} ${booking.clientPhone}`}
                    selectable
                    style={[typography.small, { color: colors.text, writingDirection: 'ltr' }]}
                  >
                    {`${texts.phone} ${booking.clientPhone}`}
                  </Text>
                ) : null}
                <Badge
                  label={statusTexts[booking.status]}
                  variant={status.variant}
                  icon={status.icon}
                />
              </View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}
