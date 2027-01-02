import Feather from '@expo/vector-icons/Feather';
import { Text, View } from 'react-native';

import { useAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import { getHomeStrings } from './strings';

type TrustSectionProps = Readonly<{
  // Room at the bottom for the floating tab bar.
  bottomInset: number;
}>;

// "Vérifiés un par un": deep olive section with three promises, each a sentence with an icon
// (docs/design/screens/03-home-scrolled.png). It shows no number: the app has no real figure to show
// (how many providers, which rating, which reply time), and it never shows an invented one.
// It must be a direct child of the page ScrollView.
export function TrustSection({ bottomInset }: TrustSectionProps) {
  const locale = useAppLocale();
  const strings = getHomeStrings(locale);
  const { colors, typography, spacing, statRow, home } = useTheme();
  const { trust } = home;

  const points = [
    { icon: 'user-check', label: strings.trustIdentity },
    { icon: 'star', label: strings.trustReviews },
    { icon: 'tag', label: strings.trustPrice },
  ] as const;

  return (
    <View
      style={{
        marginTop: trust.marginTop,
        paddingTop: trust.paddingTop,
        paddingBottom: bottomInset,
        borderTopLeftRadius: trust.radius,
        borderTopRightRadius: trust.radius,
        backgroundColor: colors.primaryDeep,
      }}
    >
      <View style={{ paddingHorizontal: spacing.page }}>
        <Text accessibilityRole="header" style={[typography.title, { color: home.onDark }]}>
          {strings.trustTitle}
        </Text>
        <Text style={[typography.body, { color: colors.onDarkMuted, marginTop: trust.leadGap }]}>
          {strings.trustLead}
        </Text>
      </View>
      <View
        style={{
          gap: trust.pointGap,
          marginHorizontal: spacing.page,
          marginTop: trust.statsMarginTop,
          paddingTop: trust.statsPaddingTop,
          borderTopWidth: statRow.dividerWidth,
          borderTopColor: trust.divider,
        }}
      >
        {points.map((point) => (
          <View
            key={point.icon}
            accessible
            accessibilityLabel={point.label}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
          >
            <View
              style={{
                width: trust.pointIconBox,
                height: trust.pointIconBox,
                borderRadius: trust.pointIconBox / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: trust.divider,
              }}
            >
              <Feather name={point.icon} size={trust.pointIconSize} color={home.onDark} />
            </View>
            <Text style={[typography.bodyStrong, { color: home.onDark, flex: 1 }]}>
              {point.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
