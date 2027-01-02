import i18n from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';

import type { BadgeVariant } from '@/components/ui';

// The trade requests of the logged-in provider: /api/provider/trade-requests (docs/api-contract.md,
// "Provider trade requests"). A provider whose trade is not in the list taps "Autre" and types it. The
// types, the check of the text, the status labels and the French texts, without React, so they are
// tested in __tests__/provider-trade-requests.test.ts.

export type TradeRequestStatus = 'PENDING' | 'ACCEPTED' | 'REFUSED';

export type TradeRequest = Readonly<{
  id: string;
  text: string;
  status: TradeRequestStatus;
  // null when there is none (a text for a refusal).
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
}>;

export const TRADE_TEXT_MIN = 3;
export const TRADE_TEXT_MAX = 60;
// The most PENDING requests a provider can have at a time (MAX_PENDING_TRADE_REQUESTS on the server).
export const MAX_PENDING_TRADE_REQUESTS = 5;

export const tradeRequestStrings = {
  other: 'Autre',
  otherHint: "Votre métier n'est pas dans la liste ? Demandez-le.",
  sheetTitle: 'Demander un métier',
  fieldLabel: 'Quel est votre métier ?',
  fieldPlaceholder: 'Par exemple : pisciniste',
  send: 'Envoyer la demande',
  cancel: 'Annuler',
  close: 'Fermer',
  sent: 'Demande envoyée',
  title: 'Mes demandes de métier',
  loading: 'Chargement de vos demandes',
  errorTitle: 'Demandes indisponibles',
  emptyTitle: 'Aucune demande',
  emptyMessage:
    "Si votre métier n'est pas dans la liste, choisissez « Autre » en modifiant votre profil.",
  failed: "Les demandes n'ont pas pu être actualisées.",
  refusedReason: (reason: string) => `Motif : ${reason}`,
  textLength: `Le métier doit avoir entre ${TRADE_TEXT_MIN} et ${TRADE_TEXT_MAX} caractères.`,
  alreadyInList: 'Ce métier est déjà dans la liste : choisissez-le dans la liste.',
  alreadyPending: 'Vous avez déjà une demande en attente pour ce métier.',
} as const;

export const statusLabels: Record<TradeRequestStatus, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Acceptée',
  REFUSED: 'Refusée',
};

export const statusVariants: Record<TradeRequestStatus, BadgeVariant> = {
  PENDING: 'warning',
  ACCEPTED: 'good',
  REFUSED: 'critical',
};

// The check before sending: the text is trimmed, 3 to 60 characters. Returns the message, or null.
export function validateTradeText(text: string): string | null {
  const length = text.trim().length;
  return length < TRADE_TEXT_MIN || length > TRADE_TEXT_MAX ? tradeRequestStrings.textLength : null;
}

export function isTradeRequest(value: unknown): value is TradeRequest {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.text === 'string' &&
    (item.status === 'PENDING' || item.status === 'ACCEPTED' || item.status === 'REFUSED') &&
    (item.reason === null || typeof item.reason === 'string') &&
    typeof item.createdAt === 'string' &&
    (item.decidedAt === null || typeof item.decidedAt === 'string')
  );
}

function invalidResponse(): ApiError {
  return new ApiError({
    status: 200,
    code: 'INVALID_RESPONSE',
    message: 'Unexpected answer of the server',
  });
}

export async function fetchTradeRequests(signal?: AbortSignal): Promise<TradeRequest[]> {
  const answer = await api.get<{ tradeRequests?: unknown }>('/api/provider/trade-requests', {
    signal,
  });
  if (!Array.isArray(answer?.tradeRequests) || !answer.tradeRequests.every(isTradeRequest)) {
    throw invalidResponse();
  }
  return answer.tradeRequests;
}

// POST: the text is sent trimmed. Answers the request that was created (status PENDING).
export async function createTradeRequest(text: string): Promise<TradeRequest> {
  const answer = await api.post<{ tradeRequest?: unknown }>('/api/provider/trade-requests', {
    text: text.trim(),
  });
  if (!isTradeRequest(answer?.tradeRequest)) throw invalidResponse();
  return answer.tradeRequest;
}

// The message of a failed list load.
export function loadErrorMessage(error: unknown): string {
  return errorMessage(error instanceof ApiError ? error.code : undefined);
}

// The message of a failed send. Each refusal of the server has its own code:
//  - TRADE_ALREADY_LISTED: the text is already a trade of the list;
//  - TRADE_REQUEST_EXISTS: a request with this text is already waiting;
//  - TOO_MANY_TRADE_REQUESTS: the provider already has the most requests waiting (in the three
//    languages of the app, from the dictionaries);
//  - VALIDATION_ERROR on `text`: the text breaks a rule of the server (the length is also checked before
//    sending, so this should not happen).
export function sendErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'TRADE_ALREADY_LISTED') return tradeRequestStrings.alreadyInList;
    if (error.code === 'TRADE_REQUEST_EXISTS') return tradeRequestStrings.alreadyPending;
    if (error.code === 'TOO_MANY_TRADE_REQUESTS') {
      return i18n.t('tradeRequests.tooMany', { max: MAX_PENDING_TRADE_REQUESTS });
    }
    if (error.code === 'VALIDATION_ERROR' && error.fields?.text !== undefined) {
      return tradeRequestStrings.textLength;
    }
  }
  return loadErrorMessage(error);
}
