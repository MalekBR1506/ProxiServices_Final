import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

// The floating tab bar hides when a screen scrolls down and comes back when it scrolls up.
// A screen only has to spread the result of useTabBarScroll() on its ScrollView / FlatList:
//   const scrollProps = useTabBarScroll();
//   <ScrollView {...scrollProps}>...</ScrollView>

// Ignore small movements, and always show the bar near the top of the list.
const SCROLL_THRESHOLD = 8;
const TOP_ZONE = 24;

type TabBarScrollContextValue = {
  // 1 when the bar is hidden, 0 when it is visible.
  hidden: SharedValue<number>;
  // The height of the bar as FloatingTabBar measured it (onLayout), or null before the first measure.
  barHeight: number | null;
  setBarHeight: (height: number) => void;
};

const TabBarScrollContext = createContext<TabBarScrollContextValue | null>(null);

export function TabBarScrollProvider({ children }: { children: ReactNode }) {
  const hidden = useSharedValue(0);
  const [barHeight, setBarHeight] = useState<number | null>(null);
  const value = useMemo(() => ({ hidden, barHeight, setBarHeight }), [hidden, barHeight]);
  return <TabBarScrollContext.Provider value={value}>{children}</TabBarScrollContext.Provider>;
}

// Used by the tab bar itself.
export function useTabBarHidden(): SharedValue<number> | null {
  return useContext(TabBarScrollContext)?.hidden ?? null;
}

// The measured height of the tab bar, or null before the first measure and outside the tabs.
export function useTabBarHeight(): number | null {
  return useContext(TabBarScrollContext)?.barHeight ?? null;
}

// Used by the tab bar itself, to report its real height.
export function useReportTabBarHeight(): ((height: number) => void) | null {
  return useContext(TabBarScrollContext)?.setBarHeight ?? null;
}

export function useTabBarScroll() {
  const hidden = useTabBarHidden();
  const lastY = useRef(0);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!hidden) return;
      const y = event.nativeEvent.contentOffset.y;
      const delta = y - lastY.current;
      if (y <= TOP_ZONE) {
        hidden.set(0);
      } else if (delta > SCROLL_THRESHOLD) {
        hidden.set(1);
      } else if (delta < -SCROLL_THRESHOLD) {
        hidden.set(0);
      } else {
        return; // too small: keep the last position so a slow scroll still adds up
      }
      lastY.current = y;
    },
    [hidden],
  );

  return { onScroll, scrollEventThrottle: 16 } as const;
}
