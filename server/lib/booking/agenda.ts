import type { BookingStatus } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { SHOWS_CLIENT_PHONE } from './serialize';
import { TIME_ZONE, tunisDay, tunisToInstant } from './slots';

// The agenda of a provider (docs/api-contract.md, "Provider agenda"): the bookings of one calendar month
// in the time zone of Tunis, grouped by day. Read only. The month starts at midnight in Tunis on the 1st
// and ends at midnight in Tunis on the 1st of the next month; the zone comes from Intl (no fixed offset).

export type AgendaBooking = {
  id: string;
  scheduledAt: string;
  status: BookingStatus;
  clientName: string;
  // The phone of the client, only once the provider accepted the booking (ACCEPTED, IN_PROGRESS,
  // COMPLETED): null for every other status, the same rule as the booking object.
  clientPhone: string | null;
  serviceTitle: string | null;
  // Where the job is (R24, the day map): the address and the position picked by the client, with the
  // same rule as the phone: only once the provider accepted the booking, null otherwise. The position
  // is also null for a booking made before positions existed.
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};
export type AgendaDay = { date: string; count: number; bookings: AgendaBooking[] };
export type Agenda = { month: string; timeZone: string; days: AgendaDay[] };

// [from, to[ of a month "YYYY-MM", as instants.
export function monthRange(month: string): { from: Date; to: Date } {
  const [year, number] = month.split('-').map(Number);
  const next = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
  return { from: tunisToInstant(`${month}-01`, 0), to: tunisToInstant(`${next}-01`, 0) };
}

type Row = {
  id: string;
  scheduledAt: Date;
  status: BookingStatus;
  address: string;
  latitude: number | null;
  longitude: number | null;
  client: { name: string; phone: string | null };
  service: { title: string } | null;
};

// Groups rows that are already sorted by time. Only the days that have a booking are made.
export function groupByDay(month: string, rows: readonly Row[]): Agenda {
  const days: AgendaDay[] = [];
  for (const row of rows) {
    const date = tunisDay(row.scheduledAt);
    let day = days.at(-1);
    if (day?.date !== date) {
      day = { date, count: 0, bookings: [] };
      days.push(day);
    }
    const accepted = SHOWS_CLIENT_PHONE.includes(row.status);
    day.bookings.push({
      id: row.id,
      scheduledAt: row.scheduledAt.toISOString(),
      status: row.status,
      clientName: row.client.name,
      clientPhone: accepted ? row.client.phone : null,
      serviceTitle: row.service?.title ?? null,
      address: accepted ? row.address : null,
      latitude: accepted ? row.latitude : null,
      longitude: accepted ? row.longitude : null,
    });
    day.count += 1;
  }
  return { month, timeZone: TIME_ZONE, days };
}

// One query for the whole month. The provider is found from the user id of the token, never from the
// request. The phone of the client, the address and the position are read but only leave for an
// accepted booking (SHOWS_CLIENT_PHONE); no email leaves.
export async function getAgenda(userId: string, month: string): Promise<Agenda> {
  const { from, to } = monthRange(month);
  const rows = await prisma.booking.findMany({
    where: { provider: { userId }, scheduledAt: { gte: from, lt: to } },
    select: {
      id: true,
      scheduledAt: true,
      status: true,
      address: true,
      latitude: true,
      longitude: true,
      client: { select: { name: true, phone: true } },
      service: { select: { title: true } },
    },
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
  });
  return groupByDay(month, rows);
}
