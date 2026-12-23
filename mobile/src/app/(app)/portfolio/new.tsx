import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { Button, Screen, Select, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import { formatRelativeDate } from '@/lib/format';
import { prepareJobPhoto } from '@/lib/photo-prepare';
import {
  POST_PHOTOS_MAX,
  POST_TEXT_MAX,
  createPost,
  newPostProblem,
  photosLeft,
  portfolioErrorKey,
} from '@/lib/portfolio';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

// The size of a photo in the strip, and of its round remove button (the hit area is widened by hitSlop to
// reach the 44 pt minimum).
const THUMB_SIZE = 96;
const REMOVE_SIZE = 32;

type FinishedJob = { id: string; description: string; scheduledAt: string };

// "Nouvelle réalisation": 1 to 6 photos from the gallery (expo-image-picker), a text, an optional finished
// job, and "Publier". It lives in (app)/ like every screen that is not a tab, so the role is checked
// here: only a provider stays. Each photo is made smaller before it is sent (lib/photo-prepare.ts).
export default function NewPostScreen() {
  const { user } = useAuth();
  if (user === null || user.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <NewPostForm />;
}

function NewPostForm() {
  const router = useRouter();
  const { t } = useTranslation();
  const toast = useToast();
  const { colors, typography, spacing, radius } = useTheme();
  const [photos, setPhotos] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const jobs = useApiGet<{ items: FinishedJob[] }>('/api/bookings?status=COMPLETED&limit=20');

  const problem = newPostProblem(text, photos.length);
  const left = photosLeft(photos.length);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/account'));

  const addPhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.show(t('portfolio.new.denied'), 'error');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: left > 1,
      selectionLimit: left,
      quality: 1,
    });
    if (result.canceled) return;
    setBusy(true);
    try {
      const prepared: string[] = [];
      for (const asset of result.assets.slice(0, left)) {
        prepared.push(
          await prepareJobPhoto({ uri: asset.uri, width: asset.width, height: asset.height }),
        );
      }
      setPhotos((current) => [...current, ...prepared].slice(0, POST_PHOTOS_MAX));
    } catch {
      toast.show(t('portfolio.new.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setSubmitted(true);
    if (problem !== null || busy) return;
    setBusy(true);
    try {
      const post = await createPost(text, photos, bookingId);
      toast.show(t('portfolio.new.published'), 'success');
      if (post) router.replace(`/portfolio/post/${encodeURIComponent(post.id)}` as never);
      else goBack();
    } catch (error) {
      toast.show(t(portfolioErrorKey(error, 'portfolio.new.failed')), 'error');
    } finally {
      setBusy(false);
    }
  };

  const jobOptions = [
    { value: '', label: t('portfolio.new.jobNone') },
    ...(jobs.data?.items ?? []).map((job) => ({
      value: job.id,
      label: job.description.slice(0, 40),
      description: formatRelativeDate(job.scheduledAt),
    })),
  ];

  return (
    <Screen contentStyle={{ gap: spacing.lg }} testID="new-post-screen">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('portfolio.new.back')}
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
        <Text
          accessibilityRole="header"
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('portfolio.new.title')}
        </Text>
      </View>

      <Text style={[typography.bodyStrong, { color: colors.text }]}>
        {t('portfolio.new.photos', { n: photos.length, max: POST_PHOTOS_MAX })}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {photos.map((uri, index) => (
          <View key={uri} style={{ width: THUMB_SIZE, height: THUMB_SIZE }}>
            <Image
              source={{ uri }}
              contentFit="cover"
              accessibilityLabel={t('portfolio.photoOf', { n: index + 1, total: photos.length })}
              style={{
                width: THUMB_SIZE,
                height: THUMB_SIZE,
                borderRadius: radius.thumbnail,
                backgroundColor: colors.surfaceAlt,
              }}
            />
            {index === 0 ? (
              <Text
                style={[
                  typography.small,
                  {
                    position: 'absolute',
                    start: spacing.xs,
                    bottom: spacing.xs,
                    color: colors.onPrimary,
                    backgroundColor: colors.primaryDeep,
                    paddingHorizontal: spacing.sm,
                    borderRadius: radius.full,
                    overflow: 'hidden',
                  },
                ]}
              >
                {t('portfolio.new.cover')}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('portfolio.new.removePhoto', { n: index + 1 })}
              onPress={() => setPhotos((current) => current.filter((item) => item !== uri))}
              hitSlop={spacing.sm}
              style={{
                position: 'absolute',
                top: -spacing.xs,
                end: -spacing.xs,
                width: REMOVE_SIZE,
                height: REMOVE_SIZE,
                borderRadius: radius.full,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <Feather name="x" size={16} color={colors.text} />
            </Pressable>
          </View>
        ))}
      </View>
      <Button
        label={t('portfolio.new.addPhotos')}
        variant="secondary"
        onPress={addPhotos}
        disabled={left === 0 || busy}
        testID="new-post-add"
      />
      {submitted && problem === 'portfolio.new.needPhoto' ? (
        <Text style={[typography.small, { color: colors.error }]} accessibilityLiveRegion="polite">
          {t(problem)}
        </Text>
      ) : null}

      <TextField
        label={t('portfolio.new.text')}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={POST_TEXT_MAX}
        error={submitted && problem === 'portfolio.new.needText' ? t(problem) : undefined}
        testID="new-post-text"
      />
      <Text style={[typography.small, { color: colors.textMuted }]}>
        {t('portfolio.new.textHint', { n: text.length, max: POST_TEXT_MAX })}
      </Text>

      <Select
        label={t('portfolio.new.job')}
        options={jobOptions}
        value={bookingId ?? ''}
        onValueChange={(value) => setBookingId(value === '' ? null : value)}
      />

      <Button
        label={t('portfolio.new.publish')}
        onPress={publish}
        loading={busy}
        testID="new-post-publish"
      />
    </Screen>
  );
}
