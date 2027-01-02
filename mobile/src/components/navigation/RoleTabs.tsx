import Feather from '@expo/vector-icons/Feather';
import { Tabs } from 'expo-router';
import { useSyncExternalStore } from 'react';

import { NotificationsProvider, useUnread } from '@/components/notifications/NotificationsProvider';
import { subscribeUnread, totalUnread } from '@/lib/chat-unread';
import { alertsBadge } from '@/lib/notification-categories';
import { badgeLabel, tabAccessibilityLabel } from '@/lib/notifications';
import { useTheme } from '@/lib/theme';
import { TAB_ANIMATION } from '@/lib/transitions';

import { FloatingTabBar } from './FloatingTabBar';
import { TabBarScrollProvider } from './tab-bar-scroll';

export type TabConfig = {
  // File name of the screen in the group, for example 'home' for (client)/home.tsx.
  name: string;
  title: string;
  icon: keyof typeof Feather.glyphMap;
  // 'unread': the tab shows the number of unread notifications (the notifications tab).
  badge?: 'unread';
};

// The tabs of one role (client, provider or admin) with the floating tab bar. A role with a notifications
// tab (badge: 'unread') gets the unread count from the server and shows it on that tab.
export function RoleTabs({ tabs }: { tabs: readonly TabConfig[] }) {
  if (tabs.some((tab) => tab.badge === 'unread')) {
    return (
      <NotificationsProvider>
        <BadgedTabs tabs={tabs} />
      </NotificationsProvider>
    );
  }
  return <TabsView tabs={tabs} unreadCount={0} />;
}

function BadgedTabs({ tabs }: { tabs: readonly TabConfig[] }) {
  const { counts } = useUnread();
  const unreadMessages = useSyncExternalStore(subscribeUnread, totalUnread);
  // The notifications that are not messages, and the unread messages of the inbox.
  return <TabsView tabs={tabs} unreadCount={alertsBadge(counts, unreadMessages)} />;
}

function TabsView({ tabs, unreadCount }: { tabs: readonly TabConfig[]; unreadCount: number }) {
  const { colors } = useTheme();

  return (
    <TabBarScrollProvider>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: TAB_ANIMATION,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        {tabs.map((tab) => {
          const count = tab.badge === 'unread' ? unreadCount : 0;
          return (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              options={{
                title: tab.title,
                tabBarBadge: badgeLabel(count) ?? undefined,
                tabBarAccessibilityLabel: tabAccessibilityLabel(tab.title, count),
                tabBarIcon: ({ color, size }) => (
                  <Feather
                    name={tab.icon}
                    size={size}
                    color={typeof color === 'string' ? color : undefined}
                  />
                ),
              }}
            />
          );
        })}
      </Tabs>
    </TabBarScrollProvider>
  );
}
