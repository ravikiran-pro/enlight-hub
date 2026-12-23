import { Redirect } from 'expo-router';
import { useStore } from '../state/store';

/** The first screen decides where to go: introduction for new people, the day for everyone else. */
export default function Index() {
  const { ready, profile } = useStore();
  if (!ready) return null;
  if (profile.onboardedAt === null) return <Redirect href="/onboarding" />;
  return <Redirect href="/(tabs)/today" />;
}
