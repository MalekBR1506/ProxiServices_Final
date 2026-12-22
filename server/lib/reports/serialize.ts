import type { ReportReason, ReportStatus } from '@/app/generated/prisma/client';

// What the author of a report gets back: only what they wrote and the status. No admin note (it is
// written for the admins) and no author.
export type ReportObject = {
  id: string;
  bookingId: string;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  createdAt: Date;
};

export const reportSelect = {
  id: true,
  bookingId: true,
  reason: true,
  description: true,
  status: true,
  createdAt: true,
} as const;
