import { getCalendars, getLocales } from 'expo-localization';
import React, { useState } from 'react';
import { Linking, Modal, ScrollView, View } from 'react-native';
import { helpLines, helpRegion } from '../domain/care';
import { useStore } from '../state/store';
import { space } from '../theme';
import { Body, Button, Muted, TextLink, Title, useColors } from './ui';

/** Shown over everything when something written sounds like danger. What was written is kept as usual. */
export function CareSheet() {
  const { care, closeCare } = useStore();
  const c = useColors();
  const [failed, setFailed] = useState<string | null>(null);
  if (!care) return null;
  const lines = helpLines(helpRegion(getLocales()[0]?.regionCode ?? null, getCalendars()[0]?.timeZone ?? null));
  return (
    <Modal visible animationType="fade" onRequestClose={closeCare} accessibilityViewIsModal>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: space.md, paddingTop: 72 }}>
        <ScrollView contentContainerStyle={{ gap: space.lg, paddingBottom: space.xxl }}>
          <Title>Let’s stop here for a moment</Title>
          <Body>What you wrote sounds very heavy. If you are thinking about ending your life or hurting yourself, please talk to a person now. You do not have to explain it well.</Body>
          <Body>If someone you trust is nearby, go to them or call them and say: “I don’t want to be alone right now.”</Body>
          {lines.map((l) => (
            <View key={l.url} style={{ gap: space.xs }}>
              <Button label={l.label} quiet={l !== lines[0]} onPress={() => void Linking.openURL(l.url).catch(() => setFailed(l.url.replace(/^tel:/, '')))} />
              <Muted>{l.detail}</Muted>
            </View>
          ))}
          {failed ? <Body raw selectable>{failed}</Body> : null}
          <Muted>This app is not a crisis service. It noticed some words on this phone, and it has told nobody.</Muted>
          <TextLink label="Close and go on" onPress={closeCare} />
        </ScrollView>
      </View>
    </Modal>
  );
}
