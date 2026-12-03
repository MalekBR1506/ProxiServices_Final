import Feather from '@expo/vector-icons/Feather';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dur, ease, useReduceMotion } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

export type ToastType = 'success' | 'error' | 'info';

type ToastItem = { id: number; message: string; type: ToastType };

type ToastContextValue = {
  show: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const ICONS: Record<ToastType, keyof typeof Feather.glyphMap> = {
  success: 'check-circle',
  error: 'alert-triangle',
  info: 'info',
};

// Shows toasts from anywhere:  const toast = useToast();  toast.show('Réservation envoyée', 'success');
// One toast at a time: a new one replaces the current one. It hides after 3 s.
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}

export function ToastProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { typography, radius, shadows, spacing, tabBar, toast } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [current, setCurrent] = useState<ToastItem | null>(null);
  const counter = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visible = useSharedValue(0);

  const show = useCallback(
    (message: string, type: ToastType = 'info') => {
      if (timer.current) clearTimeout(timer.current);
      counter.current += 1;
      setCurrent({ id: counter.current, message, type });
      AccessibilityInfo.announceForAccessibility(message);
      timer.current = setTimeout(() => setCurrent(null), toast.duration);
    },
    [toast.duration],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    const target = current ? 1 : 0;
    visible.set(reduceMotion ? target : withTiming(target, { duration: dur.fast, easing: ease }));
  }, [current, reduceMotion, visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: visible.get(),
    transform: [{ translateY: (1 - visible.get()) * spacing.lg }],
  }));

  const value = useMemo(() => ({ show }), [show]);
  // Above the floating tab bar: the same distance from the bottom as its top edge, plus a small gap.
  const bottom =
    Math.max(insets.bottom, tabBar.bottomOffset) +
    tabBar.itemHeight +
    tabBar.padding * 2 +
    toast.offsetAboveBar;

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', start: 0, end: 0, bottom, alignItems: 'center' },
          animatedStyle,
        ]}
      >
        {current ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              {
                maxWidth: toast.maxWidth,
                marginHorizontal: spacing.page,
                flexDirection: 'row',
                alignItems: 'center',
                gap: toast.gap,
                paddingVertical: toast.paddingVertical,
                paddingHorizontal: toast.paddingHorizontal,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: toast.border,
                backgroundColor: toast.background,
              },
              shadows.tabBar,
            ]}
          >
            <Feather name={ICONS[current.type]} size={toast.iconSize} color={toast[current.type]} />
            <Text style={[typography.bodyStrong, { color: toast.text, flexShrink: 1 }]}>
              {current.message}
            </Text>
          </View>
        ) : null}
      </Animated.View>
    </ToastContext.Provider>
  );
}
