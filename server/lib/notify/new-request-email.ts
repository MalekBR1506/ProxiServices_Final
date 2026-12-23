import { prisma } from '@/lib/prisma';

import { areaOfAddress, type Area } from './area';
import { sendMail } from './transport';

// The email a provider gets when a client sends a booking request (M34). It says the trade, the day
// and the time, the area (delegation and governorate), the first name of the client and a link that
// opens the request. It never says the exact address, the phone or the family name of the client.

export type MailLanguage = 'fr' | 'ar' | 'en';

export const MAIL_LANGUAGES: readonly MailLanguage[] = ['fr', 'ar', 'en'];

export function toMailLanguage(value: string | null | undefined): MailLanguage {
  return MAIL_LANGUAGES.find((language) => language === value) ?? 'fr';
}

export type NewRequestMailInput = {
  language: MailLanguage;
  providerName: string;
  clientFirstName: string;
  trade: string;
  scheduledAt: Date;
  area: Area | null;
  link: string;
  urgent: boolean;
};

const LOCALES: Record<MailLanguage, string> = {
  fr: 'fr-TN-u-nu-latn',
  ar: 'ar-TN-u-nu-latn',
  en: 'en-GB',
};

// "mardi 5 janvier à 14:30", in the time of Tunisia (UTC+1, no summer time), Latin digits.
export function formatSlot(date: Date, language: MailLanguage): { day: string; time: string } {
  const zone = 'Africa/Tunis';
  const locale = LOCALES[language];
  return {
    day: new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: zone,
    }).format(date),
    time: new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: zone,
    }).format(date),
  };
}

// The first word of the name, nothing more.
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

const TEXTS = {
  fr: {
    subject: (trade: string) => `Nouvelle demande : ${trade}`,
    urgent: 'URGENT',
    hello: (name: string) => `Bonjour ${name},`,
    intro: (client: string) => `${client} vous envoie une demande de réservation.`,
    trade: 'Métier',
    when: 'Quand',
    at: 'à',
    area: 'Zone',
    open: 'Ouvrir la demande :',
    off: 'Vous pouvez désactiver cet email dans Paramètres, Notifications.',
  },
  en: {
    subject: (trade: string) => `New request: ${trade}`,
    urgent: 'URGENT',
    hello: (name: string) => `Hello ${name},`,
    intro: (client: string) => `${client} sent you a booking request.`,
    trade: 'Trade',
    when: 'When',
    at: 'at',
    area: 'Area',
    open: 'Open the request:',
    off: 'You can turn this email off in Settings, Notifications.',
  },
  ar: {
    subject: (trade: string) => `طلب جديد: ${trade}`,
    urgent: 'عاجل',
    hello: (name: string) => `مرحبا ${name}،`,
    intro: (client: string) => `أرسل لك ${client} طلب حجز.`,
    trade: 'المهنة',
    when: 'الموعد',
    at: 'على الساعة',
    area: 'المنطقة',
    open: 'افتح الطلب:',
    off: 'يمكنك إيقاف هذا البريد من الإعدادات، الإشعارات.',
  },
} as const;

// The subject and the text of the email: a pure function, so every language is easy to test.
export function buildNewRequestEmail(input: NewRequestMailInput): {
  subject: string;
  text: string;
} {
  const t = TEXTS[input.language];
  const { day, time } = formatSlot(input.scheduledAt, input.language);
  const base = t.subject(input.trade);
  const subject = input.urgent ? `${t.urgent} - ${base}` : base;
  const lines = [
    t.hello(input.providerName),
    '',
    t.intro(input.clientFirstName),
    '',
    `${t.trade}: ${input.trade}`,
    `${t.when}: ${day} ${t.at} ${time}`,
  ];
  if (input.area) lines.push(`${t.area}: ${input.area.delegation}, ${input.area.governorate}`);
  lines.push('', t.open, input.link, '', t.off);
  return { subject, text: lines.join('\n') };
}

// proxiservice://booking/<id> opens the request in the app. APP_LINK_BASE can hold another base
// (for example a web link that redirects to the app), without the id.
export function requestLink(bookingId: string): string {
  const base = process.env.APP_LINK_BASE?.trim() || 'proxiservice://booking';
  return `${base.replace(/\/+$/, '')}/${encodeURIComponent(bookingId)}`;
}

export type EmailNewRequestResult = 'sent' | 'off' | 'skipped' | 'failed';

// Sends the email for a booking that is saved. It never throws: a mail that fails is logged (the
// booking id and the message, never an address or a text) and the booking stays. Call it in the
// background, after the answer: `after(() => emailNewRequest(booking.id, { urgent }))`.
export async function emailNewRequest(
  bookingId: string,
  options: { urgent?: boolean } = {},
): Promise<EmailNewRequestResult> {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        scheduledAt: true,
        address: true,
        client: { select: { name: true } },
        service: { select: { category: { select: { nameFr: true, nameAr: true, nameEn: true } } } },
        provider: {
          select: {
            categories: { select: { nameFr: true, nameAr: true, nameEn: true }, take: 1 },
            user: {
              select: { name: true, email: true, language: true, notifyNewRequestEmail: true },
            },
          },
        },
      },
    });
    if (!booking) return 'skipped';
    const user = booking.provider.user;
    // The provider turned these emails off in the notification settings.
    if (!user.notifyNewRequestEmail) return 'off';

    const language = toMailLanguage(user.language);
    const category = booking.service?.category ?? booking.provider.categories[0];
    const trade = category
      ? { fr: category.nameFr, ar: category.nameAr, en: category.nameEn }[language]
      : '';
    const { subject, text } = buildNewRequestEmail({
      language,
      providerName: firstNameOf(user.name),
      clientFirstName: firstNameOf(booking.client.name),
      trade,
      scheduledAt: booking.scheduledAt,
      area: areaOfAddress(booking.address),
      link: requestLink(bookingId),
      urgent: options.urgent === true,
    });
    await sendMail({ to: user.email, subject, text });
    return 'sent';
  } catch (error) {
    console.error(
      `[notify] the new-request email of booking ${bookingId} was not sent:`,
      error instanceof Error ? error.message : 'unknown error',
    );
    return 'failed';
  }
}
