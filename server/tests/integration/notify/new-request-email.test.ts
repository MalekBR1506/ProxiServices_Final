import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createBooking } from '@/lib/booking/create';
import { emailNewRequest } from '@/lib/notify/new-request-email';
import { sendMail } from '@/lib/notify/transport';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The new-request email with the real test database and the sender replaced by a fake: nothing is
// sent. The call in the booking route is `after(() => emailNewRequest(booking.id, { urgent }))`.

vi.mock('@/lib/notify/transport', () => ({ sendMail: vi.fn() }));
const send = vi.mocked(sendMail);

beforeEach(async () => {
  await resetDb();
  send.mockReset();
  send.mockResolvedValue(undefined);
});
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function setup(providerData: { language?: string; notifyNewRequestEmail?: boolean } = {}) {
  const category = await prisma.category.create({
    data: {
      slug: 'plomberie',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'x',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  const { user } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  await prisma.user.update({ where: { id: user.id }, data: providerData });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'La Marsa',
      status: 'APPROVED',
      categories: { connect: { id: category.id } },
    },
  });
  const result = await createBooking(client.id, {
    providerId: profile.id,
    scheduledAt: new Date('2027-01-05T13:30:00Z'),
    address: '12 rue des Jasmins, La Marsa',
    description: 'Fuite sous le lavabo.',
  });
  if (result.kind !== 'created') throw new Error('The booking was not created');
  return { booking: result.booking, provider: user };
}

describe('emailNewRequest', () => {
  it('sends the email to the provider, in French by default, without the address', async () => {
    const { booking, provider } = await setup();

    expect(await emailNewRequest(booking.id)).toBe('sent');

    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0]![0];
    expect(mail.to).toBe(provider.email);
    expect(mail.subject).toBe('Nouvelle demande : Plomberie');
    expect(mail.text).toContain('Leila vous envoie');
    expect(mail.text).toContain('La Marsa, Tunis');
    expect(mail.text).toContain(`proxiservice://booking/${booking.id}`);
    expect(mail.text).not.toContain('Jasmins');
    expect(mail.text).not.toContain('Karoui');
  });

  it('writes the email in the language of the provider', async () => {
    const { booking } = await setup({ language: 'en' });
    await emailNewRequest(booking.id);
    expect(send.mock.calls[0]![0].subject).toBe('New request: Plumbing');
  });

  it('puts URGENT in the subject of an urgent request', async () => {
    const { booking } = await setup();
    await emailNewRequest(booking.id, { urgent: true });
    expect(send.mock.calls[0]![0].subject).toBe('URGENT - Nouvelle demande : Plomberie');
  });

  it('sends nothing when the provider turned the emails off', async () => {
    const { booking } = await setup({ notifyNewRequestEmail: false });
    expect(await emailNewRequest(booking.id)).toBe('off');
    expect(send).not.toHaveBeenCalled();
  });

  it('does not break the booking when the email fails', async () => {
    send.mockRejectedValue(new Error('SMTP is down'));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { booking, provider } = await setup();

    expect(await emailNewRequest(booking.id)).toBe('failed');

    expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toMatchObject({
      status: 'PENDING',
    });
    // The log has the booking and the reason, never the address of the provider.
    expect(JSON.stringify(errors.mock.calls)).not.toContain(provider.email);
    errors.mockRestore();
  });

  it('skips a booking that does not exist', async () => {
    expect(await emailNewRequest('missing')).toBe('skipped');
    expect(send).not.toHaveBeenCalled();
  });
});
