import Feather from '@expo/vector-icons/Feather';
import { Tabs } from 'expo-router';

import { useTheme } from '@/lib/theme';

import { FloatingTabBar } from './FloatingTabBar';
import { TabBarScrollProvider } from './tab-bar-scroll';

export type TabConfig = {
  // File name of the screen in the group, for example 'home' for (client)/home.tsx.
  name: string;
  title: string;
  icon: keyof typeof Feather.glyphMap;
};

// The tabs of one role (client, provider or admin) with the floating tab bar.
export function RoleTabs({ tabs }: { tabs: readonly TabConfig[] }) {
  const { colors } = useTheme();

  return (
    <TabBarScrollProvider>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
      >
        {tabs.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarIcon: ({ color, size }) => (
                <Feather
                  name={tab.icon}
                  size={size}
                  color={typeof color === 'string' ? color : undefined}
                />
              ),
            }}
          />
        ))}
      </Tabs>
    </TabBarScrollProvider>
  );
}
