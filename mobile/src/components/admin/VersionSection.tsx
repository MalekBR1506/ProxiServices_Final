import Feather from '@expo/vector-icons/Feather';
import { Linking, Pressable, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import type { Evidence } from '@/lib/evidence';
import { getApiUrl } from '@/lib/session';
import { minTouchTarget, useTheme } from '@/lib/theme';

import type { EvidenceTexts } from './evidence-strings';
import {
  dateOrNotAvailable,
  photoLinks,
  respondentLine,
  responseStatusText,
} from './evidence-view';

// "Version de l'autre personne" (#155, `case` of the evidence): who the report is about, whether they
// answered (answered / waiting / no answer), the deadline of 48 hours, their text and their photos.
// A photo opens in the browser only when its link is https; any other link is listed, not opened.
export function VersionSection({
  evidence,
  texts,
}: Readonly<{ evidence: Evidence; texts: EvidenceTexts }>) {
  const { colors, typography, spacing } = useTheme();
  const reportCase = evidence.case;
  const { version } = texts;

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {version.title}
        </Text>
        {reportCase === null ? (
          <Text style={[typography.body, { color: colors.textMuted }]}>{version.noCase}</Text>
        ) : (
          <>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              {respondentLine(evidence, reportCase, texts)}
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={[typography.body, { color: colors.text }]}
            >
              {responseStatusText(reportCase, texts)}
            </Text>
            <Text style={[typography.small, { color: colors.textMuted }]}>
              {version.deadline.replace(
                '{date}',
                dateOrNotAvailable(reportCase.responseDeadline, texts),
              )}
            </Text>
            {reportCase.response === null ? null : (
              <View style={{ gap: spacing.sm }}>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {version.sentOn.replace(
                    '{date}',
                    dateOrNotAvailable(reportCase.response.createdAt, texts),
                  )}
                </Text>
                <Text style={[typography.body, { color: colors.text }]}>
                  {reportCase.response.text.trim() === ''
                    ? version.noText
                    : reportCase.response.text}
                </Text>
                {reportCase.response.photos.length > 0 ? (
                  <Text style={[typography.bodyStrong, { color: colors.text }]}>
                    {version.photos}
                  </Text>
                ) : null}
                {photoLinks(reportCase, getApiUrl(), texts).map((photo) =>
                  photo.url === null ? (
                    <Text key={photo.key} style={[typography.body, { color: colors.textMuted }]}>
                      {photo.label}
                    </Text>
                  ) : (
                    <PhotoLink
                      key={photo.key}
                      label={photo.label}
                      url={photo.url}
                      hint={version.photoHint}
                    />
                  ),
                )}
              </View>
            )}
          </>
        )}
      </View>
    </Card>
  );
}

function PhotoLink({ label, url, hint }: Readonly<{ label: string; url: string; hint: string }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => void Linking.openURL(url)}
      style={{
        minHeight: minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
      }}
    >
      <Feather name="image" size={20} color={colors.accentText} />
      <Text
        style={[
          typography.bodyStrong,
          { color: colors.accentText, textDecorationLine: 'underline' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
