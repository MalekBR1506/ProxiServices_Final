import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Badge, Button, Card } from '@/components/ui';
import {
  flagSpoken,
  isArabicText,
  maskText,
  reasonLook,
  relativeFlagDate,
  reviewErrorMessage,
  userLabel,
  type AdminChatFlag,
} from '@/lib/chat-flags';
import { useTheme } from '@/lib/theme';

// One flagged answer: the safety label (icon + word), the answer of the assistant and the message it
// answered (e-mails and phone numbers hidden), the comment of the user, who flagged it (a name, no link)
// and when. An open flag has "Marquer comme vu"; a reviewed one has a "Vu" badge.
export function FlagRow({
  flag,
  now,
  busy,
  errorCode,
  onReview,
}: Readonly<{
  flag: AdminChatFlag;
  now: Date;
  busy: boolean;
  errorCode?: string;
  onReview: (id: string) => void;
}>) {
  const { colors, typography, spacing } = useTheme();
  const { t } = useTranslation();
  const look = reasonLook(flag.reason);
  const answer = maskText(flag.message.answer, 240);
  const question = flag.message.question === null ? null : maskText(flag.message.question, 160);
  const comment = flag.comment === null ? null : maskText(flag.comment, 200);
  const direction = (text: string) =>
    ({ writingDirection: isArabicText(text) ? 'rtl' : 'ltr' }) as const;

  return (
    <Card size="sm" testID={`flag-${flag.id}`}>
      <View style={{ gap: spacing.sm }}>
        <View accessible accessibilityLabel={flagSpoken(flag, now)} style={{ gap: spacing.sm }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              flexWrap: 'wrap',
            }}
          >
            <Badge label={look.label} variant={look.variant} icon={look.icon} />
            {flag.status === 'REVIEWED' ? (
              <Badge label={t('admin.flags.reviewed')} variant="good" icon="check-circle" />
            ) : null}
          </View>
          {question === null ? null : (
            <Text
              numberOfLines={3}
              style={[typography.small, { color: colors.textMuted }, direction(question)]}
            >
              {t('admin.flags.question', { text: question })}
            </Text>
          )}
          <Text
            numberOfLines={6}
            style={[typography.body, { color: colors.text }, direction(answer)]}
          >
            {answer}
          </Text>
          {comment === null || comment === '' ? null : (
            <Text
              numberOfLines={3}
              style={[typography.small, { color: colors.text }, direction(comment)]}
            >
              {t('admin.flags.comment', { text: comment })}
            </Text>
          )}
          <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
            {userLabel(flag.user)} · {relativeFlagDate(flag.createdAt, now)}
          </Text>
        </View>
        {flag.status === 'OPEN' ? (
          <Button
            label={t('admin.flags.markReviewed')}
            variant="primary"
            size="sm"
            icon="check"
            loading={busy}
            disabled={busy}
            onPress={() => onReview(flag.id)}
            testID={`flag-review-${flag.id}`}
          />
        ) : null}
        {errorCode === undefined ? null : (
          <View
            accessible
            accessibilityRole="alert"
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <Feather name="alert-circle" size={22} color={colors.error} />
            <Text style={[typography.small, { color: colors.error, flexShrink: 1 }]}>
              {reviewErrorMessage(errorCode)}
            </Text>
          </View>
        )}
      </View>
    </Card>
  );
}
