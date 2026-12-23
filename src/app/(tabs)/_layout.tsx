import { Tabs } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { useColors } from '../../components/ui';
import { t } from '../../i18n';

/** Five destinations: the day, a pause, a replay, the map and the guide. */
export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.line, height: 64, paddingBottom: 8 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="today" options={{ title: t('Today'), tabBarIcon: ({ color }) => <Glyph color={color as string} char="◦" /> }} />
      <Tabs.Screen name="pause" options={{ title: t('Pause'), tabBarIcon: ({ color }) => <Glyph color={color as string} char="‖" /> }} />
      <Tabs.Screen name="replay" options={{ title: t('Replay'), tabBarIcon: ({ color }) => <Glyph color={color as string} char="↺" /> }} />
      <Tabs.Screen name="map" options={{ title: t('My map'), tabBarIcon: ({ color }) => <Glyph color={color as string} char="⋯" /> }} />
      <Tabs.Screen name="guide" options={{ title: t('Guide'), tabBarIcon: ({ color }) => <Glyph color={color as string} char="?" /> }} />
    </Tabs>
  );
}

function Glyph({ char, color }: { char: string; color: string | undefined }) {
  return <Text style={{ color, fontSize: 18, lineHeight: 22 }} accessibilityElementsHidden importantForAccessibility="no">{char}</Text>;
}
