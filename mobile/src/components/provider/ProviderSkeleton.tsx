import { View } from 'react-native';

import { Skeleton, SkeletonBlock } from '@/components/ui';
import { avatar, useTheme } from '@/lib/theme';

// The first load of the public provider page, in the shape of the real page (ProviderHeader, then
// "À propos" and "Services"): the arched avatar, the trade badge, the name and the area, the stat row,
// then the text and the service rows. One Skeleton (#87): screen readers hear one busy progress bar.
export function ProviderSkeleton({ label }: Readonly<{ label: string }>) {
  const { spacing, radius, statRow } = useTheme();
  const side = avatar.sizes.xl;

  return (
    <Skeleton label={label} style={{ gap: spacing.xl }} testID="provider-skeleton">
      <View style={{ gap: spacing.lg }}>
        <SkeletonBlock
          width={side}
          height={side}
          style={{
            borderTopLeftRadius: side / 2,
            borderTopRightRadius: side / 2,
            borderBottomLeftRadius: avatar.archBottomRadius,
            borderBottomRightRadius: avatar.archBottomRadius,
          }}
        />
        <SkeletonBlock width={180} height={28} radius={radius.full} />
        <View style={{ gap: spacing.xs }}>
          <SkeletonBlock width="60%" height={28} />
          <SkeletonBlock width="35%" />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {[0, 1, 2].map((index) => (
            <SkeletonBlock
              key={index}
              // flex 1 shares the row in three, as the stat row does.
              width={0}
              height={statRow.paddingVertical * 2 + 24}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <SkeletonBlock width="30%" height={20} />
        <SkeletonBlock width="100%" />
        <SkeletonBlock width="90%" />
        <SkeletonBlock width="70%" />
      </View>
      <View style={{ gap: spacing.sm }}>
        <SkeletonBlock width="30%" height={20} />
        {[0, 1, 2].map((index) => (
          <View
            key={index}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: spacing.lg,
              paddingVertical: spacing.lg,
            }}
          >
            <SkeletonBlock width="55%" />
            <SkeletonBlock width="20%" />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}
