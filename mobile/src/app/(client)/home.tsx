import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssistantCard } from '@/components/home/AssistantCard';
import { EditorialRail } from '@/components/home/EditorialRail';
import { HomeHero } from '@/components/home/HomeHero';
import { HomeTopBar } from '@/components/home/HomeTopBar';
import { getHomeStrings } from '@/components/home/strings';
import { TradesRail } from '@/components/home/TradesRail';
import { TrustSection } from '@/components/home/TrustSection';
import { firstNameOf } from '@/components/home/user';
import { useTabBarClearance } from '@/components/navigation/FloatingTabBar';
import { useTabBarScroll } from '@/components/navigation/tab-bar-scroll';
import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getAppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

// Client home (docs/design/screens/02-home.png and 03-home-scrolled.png): hero, assistant card and
// the "Métiers" rail and the "Vérifiés un par un" section.
export default function HomeScreen() {
  const { colors, home, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const focused = useIsFocused();
  const tabBarScroll = useTabBarScroll();
  const tabBarClearance = useTabBarClearance();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const [barSolid, setBarSolid] = useState(false);
  const locale = getAppLocale();
  const { user } = useAuth();
  const firstName = firstNameOf(user);

  // The top bar turns into glass when the bottom of the hero reaches it.
  const barHeight = insets.top + home.topBar.paddingVertical * 2 + home.topBar.rowHeight;
  const solidFrom = home.hero.height - barHeight;

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    tabBarScroll.onScroll(event);
    const passed = event.nativeEvent.contentOffset.y > solidFrom;
    if (passed !== barSolid) setBarSolid(passed);
  };

  // The card appears right after the hero button (greeting, headline lines, button, then the card).
  const assistantDelay =
    home.reveal.startDelay + home.reveal.stagger * 3 + home.reveal.lineStagger * 2;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* White clock over the dark hero; over the glass bar it follows the theme (dark on light, light on dark). */}
      {focused ? <StatusBar style={barSolid && !isDark ? 'dark' : 'light'} /> : null}
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={tabBarScroll.scrollEventThrottle}
        contentInsetAdjustmentBehavior="never"
        style={{ flex: 1 }}
      >
        <HomeHero
          scrollY={scrollY}
          firstName={firstName}
          onFind={() => router.navigate('/search')}
        />
        <AssistantCard
          delay={assistantDelay}
          // Placeholder until the assistant screen exists (Malek's M10).
          onPress={() => toast.show(getHomeStrings(locale).assistantSoon, 'info')}
        />
        <TradesRail
          locale={locale}
          // The Search tab (step 4 reads `category`); it opens filtered on that trade.
          onSelect={(category) => router.navigate({ pathname: '/search', params: { category } })}
        />
        <EditorialRail locale={locale} />
        <TrustSection bottomInset={tabBarClearance} />
      </Animated.ScrollView>
      {/* No city: it will be shown when the position of the phone is known (expo-location). */}
      <HomeTopBar solid={barSolid} userName={user?.name ?? ''} />
    </View>
  );
}
