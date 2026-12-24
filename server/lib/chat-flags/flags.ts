import type { ChatFlagReason, ChatFlagStatus, Prisma } from '@/app/generated/prisma/client';
import { logAdminAction } from '@/lib/admin/log';
import { prisma } from '@/lib/prisma';
import {
  DEFAULT_LIMIT,
  type AdminChatFlagsQuery,
  type CreateChatFlagInput,
} from '@/lib/validation/chat-flag';

// The flags of the answers of the chatbot (docs/api-contract.md, "Chat flags"): a user flags an answer,
// an admin lists the flags and marks them REVIEWED. Everything is filtered and counted by the database.

export type CreateFlagResult =
  | {
      kind: 'ok';
      flag: {
        id: string;
        messageId: string;
        reason: ChatFlagReason;
        comment: string | null;
        status: ChatFlagStatus;
        createdAt: Date;
      };
    }
  | { kind: 'answer_not_found' }
  | { kind: 'already_flagged' };

const flagSelect = {
  id: true,
  messageId: true,
  reason: true,
  comment: true,
  status: true,
  createdAt: true,
} satisfies Prisma.ChatFlagSelect;

// Finds the answer to flag: an ASSISTANT message of a conversation of this user, by its id or by its
// text. By text, the newest answer with that text that the user has not flagged yet; if the user flagged
// all of them, `flagged` is true. A message of the client, of another user, or one that does not exist
// is `null`: the same answer for all three.
async function findAnswer(
  userId: string,
  input: CreateChatFlagInput,
): Promise<{ id: string; flagged: boolean } | null> {
  const where: Prisma.ChatMessageWhereInput = {
    role: 'ASSISTANT',
    conversation: { userId },
    ...(input.messageId !== undefined ? { id: input.messageId } : { content: input.answer }),
  };
  const rows = await prisma.chatMessage.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 20,
    select: { id: true, chatFlags: { where: { userId }, select: { id: true } } },
  });
  if (rows.length === 0) return null;
  const free = rows.find((row) => row.chatFlags.length === 0);
  return free ? { id: free.id, flagged: false } : { id: rows[0].id, flagged: true };
}

export async function createChatFlag(
  userId: string,
  input: CreateChatFlagInput,
): Promise<CreateFlagResult> {
  const answer = await findAnswer(userId, input);
  if (answer === null) return { kind: 'answer_not_found' };
  if (answer.flagged) return { kind: 'already_flagged' };

  try {
    const flag = await prisma.chatFlag.create({
      data: {
        userId,
        messageId: answer.id,
        reason: input.reason,
        comment: input.comment ?? null,
      },
      select: flagSelect,
    });
    return { kind: 'ok', flag };
  } catch (error) {
    // Two requests at the same moment: the unique key (userId, messageId) lets only one win.
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      return { kind: 'already_flagged' };
    }
    throw error;
  }
}

const adminSelect = {
  ...flagSelect,
  adminNote: true,
  reviewedAt: true,
  user: { select: { id: true, name: true } },
  message: { select: { id: true, content: true, conversationId: true, createdAt: true } },
} satisfies Prisma.ChatFlagSelect;

type AdminRow = Prisma.ChatFlagGetPayload<{ select: typeof adminSelect }>;

export type AdminChatFlag = {
  id: string;
  reason: ChatFlagReason;
  comment: string | null;
  status: ChatFlagStatus;
  adminNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  // Who flagged: only { id, name }, never the email or the phone.
  user: { id: string; name: string };
  // The flagged answer, and the message of the client it answers (null if it can not be found).
  message: { id: string; conversationId: string; answer: string; question: string | null };
};

// The message of the client that came just before each answer, found with ONE query for the whole page.
async function questionsOf(rows: readonly AdminRow[]): Promise<Map<string, string>> {
  const conversationIds = [...new Set(rows.map((row) => row.message.conversationId))];
  if (conversationIds.length === 0) return new Map();
  const clientMessages = await prisma.chatMessage.findMany({
    where: { conversationId: { in: conversationIds }, role: 'USER' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { conversationId: true, content: true, createdAt: true },
  });
  const questions = new Map<string, string>();
  for (const row of rows) {
    const before = clientMessages.filter(
      (message) =>
        message.conversationId === row.message.conversationId &&
        message.createdAt.getTime() <= row.message.createdAt.getTime(),
    );
    const last = before.at(-1);
    if (last) questions.set(row.message.id, last.content);
  }
  return questions;
}

function toAdminFlag(row: AdminRow, questions: Map<string, string>): AdminChatFlag {
  return {
    id: row.id,
    reason: row.reason,
    comment: row.comment,
    status: row.status,
    adminNote: row.adminNote,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    user: row.user,
    message: {
      id: row.message.id,
      conversationId: row.message.conversationId,
      answer: row.message.content,
      question: questions.get(row.message.id) ?? null,
    },
  };
}

// One page of flags, newest first (the id breaks ties), with the filters on the reason and the status.
// `counts` has the number of flags in each status for the reason asked (all reasons without one).
export async function listChatFlags(query: AdminChatFlagsQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const reasonWhere: Prisma.ChatFlagWhereInput = query.reason ? { reason: query.reason } : {};
  const where: Prisma.ChatFlagWhereInput = {
    ...reasonWhere,
    ...(query.status ? { status: query.status } : {}),
  };

  const [total, groups, rows] = await Promise.all([
    prisma.chatFlag.count({ where }),
    prisma.chatFlag.groupBy({ by: ['status'], where: reasonWhere, _count: { _all: true } }),
    prisma.chatFlag.findMany({
      where,
      select: adminSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const counts: Record<ChatFlagStatus, number> = { OPEN: 0, REVIEWED: 0 };
  for (const group of groups) counts[group.status] = group._count._all;
  const questions = await questionsOf(rows);
  return { items: rows.map((row) => toAdminFlag(row, questions)), page, limit, total, counts };
}

export type ReviewFlagResult =
  { kind: 'ok'; flag: AdminChatFlag } | { kind: 'not_found' } | { kind: 'conflict' };

// Marks a flag REVIEWED for the admin `adminId`. ONE conditional update ("where the id matches and the
// status is still OPEN"), so two admins at the same moment can not both win: the second gets a 409. The
// update and the row of the admin log (CHAT_FLAG_REVIEWED, target the flagged answer) are ONE
// transaction: if the log can not be written, the flag is not changed either.
export function reviewChatFlag(
  id: string,
  note: string | undefined,
  adminId: string,
): Promise<ReviewFlagResult> {
  return prisma.$transaction(async (tx): Promise<ReviewFlagResult> => {
    const current = await tx.chatFlag.findUnique({
      where: { id },
      select: { status: true, messageId: true },
    });
    if (current === null) return { kind: 'not_found' };
    if (current.status !== 'OPEN') return { kind: 'conflict' };

    const { count } = await tx.chatFlag.updateMany({
      where: { id, status: 'OPEN' },
      data: {
        status: 'REVIEWED',
        reviewedAt: new Date(),
        ...(note !== undefined && { adminNote: note }),
      },
    });
    if (count === 0) return { kind: 'conflict' };

    await logAdminAction(tx, {
      adminId,
      action: 'CHAT_FLAG_REVIEWED',
      targetType: 'CHAT_MESSAGE',
      targetId: current.messageId,
      note: note ? `OPEN -> REVIEWED: ${note}` : 'OPEN -> REVIEWED',
    });

    const row = await tx.chatFlag.findUnique({ where: { id }, select: adminSelect });
    if (!row) return { kind: 'not_found' };
    return { kind: 'ok', flag: toAdminFlag(row, await questionsOf([row])) };
  });
}
