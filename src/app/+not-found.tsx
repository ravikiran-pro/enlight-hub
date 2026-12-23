import { Redirect } from 'expo-router';
import React from 'react';

/** An unknown link, or a preview hosted under another path, opens the app at its start. */
export default function NotFound() {
  return <Redirect href="/" />;
}
