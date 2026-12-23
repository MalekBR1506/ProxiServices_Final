import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { Card, Screen, SegmentedControl } from '@/components/ui';
import { pickLanguage } from '@/i18n/languages';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { isRightToLeft, legalBlocks, legalKindFromParam, type LegalKind, type Span } from './legal';

// "Confidentialité et conditions": the privacy policy and the terms of use in two tabs, in the language
// of the app (French, Arabic or English). The texts are bundled with the app (legal-text.ts), nothing
// is fetched. Opened from the profile of a client, the account of a provider and the sign-up screen
// (docs/legal). `?tab=terms` opens the terms first.
export default function LegalScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const [kind, setKind] = useState<LegalKind>(legalKindFromParam(params.tab));

  const language = pickLanguage(i18n.language);
  const blocks = legalBlocks(kind, language);

  // The document is written in `language`, which is not always the direction of the device (the layout
  // only flips after a restart), so the direction of the text and of the bullets is set here.
  const rtl = isRightToLeft(language);
  const textDirection = {
    textAlign: rtl ? ('right' as const) : ('left' as const),
    writingDirection: rtl ? ('rtl' as const) : ('ltr' as const),
  };
  // A row reads from the right in Arabic: 'row' already does it when the device layout is flipped.
  const rowDirection = rtl === I18nManager.isRTL ? ('row' as const) : ('row-reverse' as const);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const spans = (parts: Span[], style: object) =>
    parts.map((span, index) => (
      <Text
        key={`${index}-${span.text.slice(0, 12)}`}
        style={span.bold ? [typography.bodyStrong, style] : undefined}
      >
        {span.text}
      </Text>
    ));

  return (
    <Screen contentStyle={{ gap: spacing.lg }} testID="legal-screen">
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
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('legal.title')}
        </Text>
      </View>

      <SegmentedControl
        options={[
          { value: 'privacy', label: t('legal.privacyTab') },
          { value: 'terms', label: t('legal.termsTab') },
        ]}
        value={kind}
        onChange={setKind}
        accessibilityLabel={t('legal.tabs')}
        testID="legal-tabs"
      />

      <View style={{ gap: spacing.md }} testID={`legal-${kind}-${language}`}>
        {blocks.map((block, index) => {
          const key = `${kind}-${index}`;
          switch (block.type) {
            case 'title':
              // The title of the document: the tab already says it, the screen reader still gets it.
              return (
                <Text
                  key={key}
                  accessibilityRole="header"
                  style={[typography.heading, textDirection, { color: colors.text }]}
                >
                  {block.spans.map((span) => span.text).join('')}
                </Text>
              );
            case 'heading':
              return (
                <Text
                  key={key}
                  accessibilityRole="header"
                  style={[
                    typography.heading,
                    textDirection,
                    { color: colors.text, marginTop: spacing.md },
                  ]}
                >
                  {block.spans.map((span) => span.text).join('')}
                </Text>
              );
            case 'note':
              return (
                <View
                  key={key}
                  style={{
                    padding: spacing.md,
                    borderRadius: radius.input,
                    backgroundColor: colors.surfaceAlt,
                  }}
                >
                  <Text style={[typography.bodyStrong, textDirection, { color: colors.text }]}>
                    {block.spans.map((span) => span.text).join('')}
                  </Text>
                </View>
              );
            case 'paragraph':
              return (
                <Text key={key} style={[typography.body, textDirection, { color: colors.text }]}>
                  {spans(block.spans, { color: colors.text })}
                </Text>
              );
            case 'list':
              return (
                <View key={key} style={{ gap: spacing.sm }}>
                  {block.items.map((item, position) => (
                    <View
                      key={`${key}-${position}`}
                      style={{ flexDirection: rowDirection, gap: spacing.sm }}
                    >
                      <Text style={[typography.body, { color: colors.textMuted }]}>•</Text>
                      <Text
                        style={[typography.body, textDirection, { color: colors.text, flex: 1 }]}
                      >
                        {spans(item, { color: colors.text })}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            case 'table':
              return (
                <View key={key} style={{ gap: spacing.sm }}>
                  {block.rows.map((row, position) => (
                    <Card key={`${key}-${position}`} size="sm">
                      <View style={{ gap: spacing.xs }}>
                        <Text
                          style={[typography.bodyStrong, textDirection, { color: colors.text }]}
                        >
                          {row.title.map((span) => span.text).join('')}
                        </Text>
                        {row.fields.map((field) => (
                          <Text
                            key={field.label}
                            style={[typography.body, textDirection, { color: colors.text }]}
                          >
                            <Text style={[typography.bodyStrong, { color: colors.textMuted }]}>
                              {`${field.label} : `}
                            </Text>
                            {field.spans.map((span) => span.text).join('')}
                          </Text>
                        ))}
                      </View>
                    </Card>
                  ))}
                </View>
              );
          }
        })}
      </View>
    </Screen>
  );
}
