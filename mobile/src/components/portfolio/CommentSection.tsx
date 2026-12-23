import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  TextField,
  useToast,
} from '@/components/ui';
import { api } from '@/lib/api';
import { formatRelativeDate } from '@/lib/format';
import {
  COMMENT_TEXT_MAX,
  commentsPath,
  portfolioErrorKey,
  postPath,
  readComments,
  viewState,
  type PostComment,
} from '@/lib/portfolio';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

type CommentsAnswer = { items: PostComment[]; total: number };

// The comments under a post, newest first, and the box to write one. The author can delete their own,
// and the owner of the post can hide any (the server says it with `canDelete`). Phone numbers and
// emails are hidden by the server: the hint says so.
export function CommentSection({ postId }: Readonly<{ postId: string }>) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors, typography, spacing } = useTheme();
  const { data, error, loading, refresh } = useApiGet<CommentsAnswer>(commentsPath(postId));
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const comments = data ? readComments(data.items) : [];
  const state = viewState(data ? { items: comments } : null, error, loading);
  const canSend = text.trim().length > 0 && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      await api.post(`${postPath(postId)}/comments`, { text: text.trim() });
      setText('');
      refresh();
    } catch (failure) {
      toast.show(t(portfolioErrorKey(failure, 'portfolio.comment.failed')), 'error');
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: PostComment) => {
    try {
      await api.delete(`${postPath(postId)}/comments/${encodeURIComponent(comment.id)}`);
      toast.show(t('portfolio.comment.removed'), 'success');
      refresh();
    } catch (failure) {
      toast.show(t(portfolioErrorKey(failure, 'portfolio.comment.failed')), 'error');
    }
  };

  let list;
  if (state === 'loading') {
    list = <LoadingState variant="skeleton" rows={2} label={t('states.loading')} />;
  } else if (state === 'error') {
    list = <ErrorState compact message={t('portfolio.post.commentsError')} onRetry={refresh} />;
  } else if (state === 'empty') {
    list = <EmptyState icon="message-circle" title={t('portfolio.post.noComments')} />;
  } else {
    list = (
      <View style={{ gap: spacing.md }} testID="comment-list">
        {comments.map((comment) => (
          <View key={comment.id} style={{ flexDirection: 'row', gap: spacing.md }}>
            <Avatar
              name={comment.author.name}
              source={comment.author.avatarUrl ?? undefined}
              size="sm"
            />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                {comment.author.name}
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {`  ${formatRelativeDate(comment.createdAt)}`}
                </Text>
              </Text>
              <Text style={[typography.body, { color: colors.text }]}>{comment.text}</Text>
            </View>
            {comment.canDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('portfolio.comment.remove')}
                onPress={() => remove(comment)}
                hitSlop={spacing.sm}
                testID={`comment-remove-${comment.id}`}
                style={{
                  width: minTouchTarget,
                  height: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name="trash-2" size={20} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {t('portfolio.post.commentsTitle', { n: data?.total ?? 0 })}
      </Text>
      <TextField
        label={t('portfolio.comment.label')}
        placeholder={t('portfolio.comment.placeholder')}
        value={text}
        onChangeText={setText}
        maxLength={COMMENT_TEXT_MAX}
        multiline
        testID="comment-input"
      />
      <Text style={[typography.small, { color: colors.textMuted }]}>
        {t('portfolio.comment.masked')}
      </Text>
      <Button
        label={t('portfolio.comment.send')}
        onPress={send}
        loading={sending}
        disabled={!canSend}
        testID="comment-send"
      />
      {list}
    </View>
  );
}
