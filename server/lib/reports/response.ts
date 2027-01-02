import { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { ReportResponseInput } from '@/lib/validation/dispute';

import { respondentOf, responseDeadline } from './dispute-notifications';

// The version of the person a report is about (M37 case file, docs/api-contract.md, "Report response").
// Only that person can give it, once, within 48 hours of the creation of the report, and not after an
// admin closed the report. The admin reads it in the case file.

export type ReportResponseItem = { id: string; text: string; photos: string[]; createdAt: Date };

export type GiveResponseResult =
  | { kind: 'created'; response: ReportResponseItem }
  // The report does not exist, or the caller is not the person it is about (the same answer for both:
  // nobody can find out that a report about somebody else exists).
  | { kind: 'not-found' }
  | { kind: 'already-sent' }
  | { kind: 'closed' };

export function photosOf(value: Prisma.JsonValue | null): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function giveReportResponse(
  userId: string,
  reportId: string,
  input: ReportResponseInput,
  now: Date = new Date(),
): Promise<GiveResponseResult> {
  return prisma.$transaction(async (tx): Promise<GiveResponseResult> => {
    const report = await tx.report.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        status: true,
        reporterId: true,
        createdAt: true,
        booking: { select: { clientId: true, provider: { select: { userId: true } } } },
      },
    });
    if (report === null || respondentOf(report.booking, report.reporterId) !== userId) {
      return { kind: 'not-found' };
    }
    const closed = report.status === 'RESOLVED' || report.status === 'REJECTED';
    if (closed || now.getTime() > responseDeadline(report.createdAt).getTime()) {
      return { kind: 'closed' };
    }
    if ((await tx.reportResponse.count({ where: { reportId } })) > 0) {
      return { kind: 'already-sent' };
    }
    try {
      const row = await tx.reportResponse.create({
        data: {
          reportId,
          responderId: userId,
          text: input.text,
          photos: input.photos && input.photos.length > 0 ? input.photos : Prisma.DbNull,
        },
        select: { id: true, text: true, photos: true, createdAt: true },
      });
      return {
        kind: 'created',
        response: {
          id: row.id,
          text: row.text,
          photos: photosOf(row.photos),
          createdAt: row.createdAt,
        },
      };
    } catch (error) {
      // Two answers at the same moment: the unique index lets only one win.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return { kind: 'already-sent' };
      }
      throw error;
    }
  });
}
