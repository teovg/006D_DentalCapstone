import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/ui/kit';
import { color, elevation, size, space, type } from '@/ui/tokens';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompactWidth = width < 360;
  const bottomPadding = Math.max(insets.bottom, space[1]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: color.ink,
        tabBarInactiveTintColor: color.inkMuted,
        tabBarLabelStyle: {
          ...type.caption,
          ...(isCompactWidth ? { fontSize: 11, lineHeight: 14 } : {}),
          marginBottom: 0,
        },
        tabBarItemStyle: {
          paddingHorizontal: isCompactWidth ? 0 : 2,
          paddingVertical: space[1],
        },
        tabBarStyle: {
          backgroundColor: color.raised,
          borderTopWidth: 0,
          boxShadow: elevation.dock,
          minHeight: size.tabBar + bottomPadding,
          height: 'auto' as unknown as number,
          paddingTop: space[1],
          paddingBottom: bottomPadding,
        },
        sceneStyle: {
          backgroundColor: color.canvas,
        },
      }}
    >
      <Tabs.Screen
        name="inicio/index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ focused }) => (
            <Icon
              name="home"
              size={size.icon}
              filled={focused}
              tone={focused ? 'default' : 'muted'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="boca/index"
        options={{
          title: 'Mi boca',
          tabBarIcon: ({ focused }) => (
            <Icon
              name="tooth"
              size={size.icon}
              filled={focused}
              tone={focused ? 'default' : 'muted'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="seguimiento/index"
        options={{
          title: 'Seguimiento',
          tabBarIcon: ({ focused }) => (
            <Icon
              name="calendar"
              size={size.icon}
              filled={focused}
              tone={focused ? 'default' : 'muted'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="documentos/index"
        options={{
          title: 'Documentos',
          tabBarIcon: ({ focused }) => (
            <Icon
              name="documents"
              size={size.icon}
              filled={focused}
              tone={focused ? 'default' : 'muted'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
