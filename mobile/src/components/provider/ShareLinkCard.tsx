import * as Linking from 'expo-linking';
import { Share, Text, View } from 'react-native';

import { Button, Card, useToast } from '@/components/ui';
import { useAppLocale } from '@/lib/locale';
import { useApiGet } from '@/lib/useApi';
import { useTheme } from '@/lib/theme';

import { shareProvider } from './share';
import {
  MY_SHARE_PATH,
  readReferralCount,
  readShareSlug,
  referralText,
  shareLinkContent,
  shareLinkTexts,
  sharePath,
} from './share-link';

// The "Mon lien" card of the Profil tab of a provider (task R34): the link to their page, how many clients
// came through it, and a button that opens the phone's own share sheet. No copy button and no QR code: the app has no package for
// them. The link can be selected and copied by a long press.
export function ShareLinkCard() {
  const locale = useAppLocale();
  const texts = shareLinkTexts(locale);
  const { colors, typography, spacing } = useTheme();
  const toast = useToast();
  const { data, error, loading, refresh } = useApiGet<unknown>(MY_SHARE_PATH);
  const slug = data === null ? null : readShareSlug(data);
  const url = slug === null ? null : Linking.createURL(sharePath(slug));
  const referrals = data === null ? null : readReferralCount(data);

  const share = async (link: string) => {
    const outcome = await shareProvider(
      (content) => Share.share(content),
      shareLinkContent(link, texts),
    );
    if (outcome === 'failed') toast.show(texts.shareFailed, 'error');
  };

  let body;
  if (url !== null) {
    body = (
      <View style={{ gap: spacing.md }}>
        <View accessible accessibilityLabel={`${texts.linkLabel} : ${url}`}>
          <Text style={[typography.small, { color: colors.textMuted }]}>{texts.linkLabel}</Text>
          <Text selectable style={[typography.body, { color: colors.text }]}>
            {url}
          </Text>
        </View>
        {referrals === null ? null : (
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {referralText(referrals, locale, texts)}
          </Text>
        )}
        <Button
          variant="primary"
          icon="share-2"
          label={texts.share}
          onPress={() => void share(url)}
        />
      </View>
    );
  } else if (error || (data !== null && slug === null)) {
    body = (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityRole="alert" style={[typography.body, { color: colors.error }]}>
          {texts.error}
        </Text>
        <Button variant="secondary" size="sm" label={texts.retry} onPress={refresh} />
      </View>
    );
  } else if (loading) {
    body = (
      <Text accessibilityLiveRegion="polite" style={[typography.body, { color: colors.textMuted }]}>
        {texts.loading}
      </Text>
    );
  }

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {texts.title}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>{texts.intro}</Text>
        {body}
      </View>
    </Card>
  );
}
