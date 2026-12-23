import * as Updates from 'expo-updates';
import React from 'react';
import { View } from 'react-native';
import { space } from '../theme';
import { Body, TextLink } from './ui';

/** Shown once a newer version has arrived in the background. Never restarts the app by itself. */
export function NewVersion() {
  const { isUpdatePending } = Updates.useUpdates();
  if (!isUpdatePending) return null;
  return (
    <View style={{ gap: space.xs }}>
      <Body>A new version is ready.</Body>
      <TextLink label="Open it" onPress={() => void Updates.reloadAsync().catch(() => undefined)} />
    </View>
  );
}
