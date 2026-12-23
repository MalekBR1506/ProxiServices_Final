import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, I18nManager, Pressable, Text, View } from 'react-native';

import { CommentSection } from '@/components/portfolio/CommentSection';
import { LikeButton } from '@/components/portfolio/LikeButton';
import { PostPhotos } from '@/components/portfolio/PostPhotos';
import { ShareButton } from '@/components/portfolio/ShareButton';
import { usePostLike } from '@/components/portfolio/usePostLike';
import { Avatar, Badge, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatRelativeDate } from '@/lib/format';
import {
  APP_NAME,
  portfolioErrorKey,
  postPath,
  readPost,
  shortText,
  type Post,
} from '@/lib/portfolio';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

// One post: photos to swipe, the text, the like button with its count, share, and the comments with
// their input. Open to every logged-in user. The provider who wrote it can delete it.
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { data, error, loading, refresh } = useApiGet<{ post: unknown }>(id ? postPath(id) : null);
  const post = data ? readPost(data.post) : null;

  return (
    <Screen contentStyle={{ gap: spacing.lg }} testID="post-screen">
      {post ? (
        <PostBody post={post} />
      ) : error || (!loading && data !== null) ? (
        <>
          <BackRow />
          <ErrorState title={t('portfolio.post.errorTitle')} onRetry={refresh} />
        </>
      ) : (
        <>
          <BackRow />
          <LoadingState variant="skeleton" rows={3} label={t('portfolio.post.loading')} />
        </>
      )}
    </Screen>
  );
}

function BackRow() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('buttons.back')}
        hitSlop={spacing.sm}
        onPress={goBack}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          marginStart: -spacing.md,
        }}
      >
        <Feather
          name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
          size={24}
          color={colors.text}
        />
      </Pressable>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text, flex: 1 }]}>
        {t('portfolio.post.title')}
      </Text>
    </View>
  );
}

function PostBody({ post: initial }: Readonly<{ post: Post }>) {
  const router = useRouter();
  const { t } = useTranslation();
  const toast = useToast();
  const { user } = useAuth();
  const { colors, typography, spacing } = useTheme();
  const { post, toggle, failed } = usePostLike(initial);
  const mine = useApiGet<{ profile: { id: string } }>(
    user?.role === 'PROVIDER' ? '/api/provider/profile' : null,
  );
  const isOwner = mine.data !== null && mine.data.profile.id === post.provider.id;

  const confirmDelete = () => {
    Alert.alert(t('portfolio.post.deleteTitle'), t('portfolio.post.deleteText'), [
      { text: t('buttons.cancel'), style: 'cancel' },
      {
        text: t('portfolio.post.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(postPath(post.id));
            toast.show(t('portfolio.post.deleted'), 'success');
            router.back();
          } catch (error) {
            toast.show(t(portfolioErrorKey(error, 'portfolio.post.deleteFailed')), 'error');
          }
        },
      },
    ]);
  };

  return (
    <>
      <BackRow />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={post.provider.name}
        onPress={() => router.push(`/portfolio/${encodeURIComponent(post.provider.id)}` as never)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          minHeight: minTouchTarget,
        }}
      >
        <Avatar name={post.provider.name} source={post.provider.avatarUrl ?? undefined} size="md" />
        <View style={{ flex: 1 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{post.provider.name}</Text>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {formatRelativeDate(post.createdAt)}
          </Text>
        </View>
      </Pressable>

      <PostPhotos photos={post.photos} />

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
        <LikeButton liked={post.likedByMe} count={post.likeCount} onPress={toggle} />
        <ShareButton
          label={t('portfolio.share.post')}
          title={post.provider.name}
          message={t('portfolio.share.postMessage', {
            name: post.provider.name,
            text: shortText(post.text),
            app: APP_NAME,
          })}
          testID="post-share"
        />
      </View>
      {failed ? (
        <Text style={[typography.small, { color: colors.error }]} accessibilityLiveRegion="polite">
          {t('errors.generic')}
        </Text>
      ) : null}

      <Text style={[typography.body, { color: colors.text }]}>{post.text}</Text>
      {post.bookingId !== null ? (
        <Badge variant="neutral" icon="check-circle" label={t('portfolio.post.linkedJob')} />
      ) : null}
      {isOwner ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('portfolio.post.delete')}
          onPress={confirmDelete}
          testID="post-delete"
          style={{ minHeight: minTouchTarget, justifyContent: 'center' }}
        >
          <Text style={[typography.bodyStrong, { color: colors.error }]}>
            {t('portfolio.post.delete')}
          </Text>
        </Pressable>
      ) : null}

      <CommentSection postId={post.id} />
    </>
  );
}
