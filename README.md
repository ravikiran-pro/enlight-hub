# Return

A private self-awareness companion. Return helps a person notice a recurring pattern in ordinary life, try a different response, and see what changed. It combines a guided first open, daily experiments, interactive practices, configurable reminders, a journal that can be replayed, a personal map of connections, and a source-grounded guide.

Built with Expo SDK 58, React Native 0.88, Expo Router, and SQLite. Android first; the architecture is iOS-compatible.

## Run it

Requirements: Node 20 or newer. The app uses native modules (SQLite, notifications), so run it from a development build rather than Expo Go.

```bash
npm install
npx expo start            # dev server; press "a" for Android when a development build is installed
npm test                  # domain unit tests
npm run typecheck         # TypeScript
npm run server            # optional companion service (see Configuration)
```

Reset to a clean first launch: Settings → Delete everything on this phone.

## Build an installable Android APK

The project is managed by Expo (native folders are generated, not committed). Build in the cloud with EAS. You need a free Expo account.

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview   # produces an installable .apk
```

The `preview` profile is defined in `eas.json` with `"buildType": "apk"`. Install the APK on the phone and open it.

Local Gradle builds are also possible (`npx expo prebuild --platform android`, then `./gradlew assembleRelease`), but they need the Android SDK installed and `ANDROID_HOME` set.

## Configuration

Copy `.env.example` to `.env`. Everything is optional.

| Variable | Where | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_RETURN_AI_URL` | app | Base URL of the companion service. Empty = on-device companion only. |
| `ANTHROPIC_API_KEY` | server only | Model key. Never placed in the app. Without it the service answers 503 and the app falls back. |
| `RETURN_AI_MODEL` | server only | Default `claude-haiku-5-5`. |
| `RETURN_RATE_PER_MIN` | server only | Requests per client per minute. Default 20. |
| `PORT` | server only | Default 8787. |

AI replies are off until the person turns on **Allow AI guide replies** in Settings. Only the chosen question, approved lesson and practice text, and short pattern summaries are sent. Journal entries are never sent.

## How it is organised

```
src/app/                 Expo Router screens
  index.tsx              first-launch redirect
  onboarding.tsx         interactive introduction, resumable, ends in an editable plan
  (tabs)/                Today · Pause · Replay · My map · Guide
  practice/[id].tsx      one runner for every practice kind
  capture.tsx            record a moment, a return, or manual screen time
  settings.tsx           rhythm, appearance, consent, data, sources
src/domain/              pure logic, no React Native imports, unit-tested
  practices.ts           the practice engine (data-driven; add an entry to add a practice)
  lessons.ts             approved lessons with attribution and source links
  patterns.ts            connections derived from entries on every read
  today.ts               chooses one experiment and explains why
  review.ts              weekly review; invites a second observation before claiming a trend
  companion.ts           retrieval and the on-device companion
  time.ts                personal day, quiet hours, cue planning
  onboarding.ts          branching questions and plan building
  sample.ts              the fictional sample journey (removable)
src/data/                SQLite schema, migrations, repository
src/services/            notification scheduling, companion client
src/state/store.tsx      app store; every write goes to SQLite, then reloads
src/components/          primitives, the lamp motif, timer
server/index.mjs         companion service (dependency-free Node)
__tests__/               domain tests
```

### Design decisions

- **Patterns are derived, not stored.** The map is recomputed from entries each time. Deleting an entry removes its contribution everywhere. Only the person's decision about a link (confirmed, unclear, rejected) is stored, keyed to the pattern.
- **Rejected links are excluded from advice**, and can be restored from the map.
- **Nothing is inferred from phone duration.** Patterns need at least two supporting moments and always show counts, exceptions and an alternative explanation.
- **Stopping early is recorded as information.** There are no streaks, scores or rankings. Private stars mark attempts or discoveries.
- **The companion can only cite what it was given.** Source ids from a remote reply are accepted only if they were offered in the request. The on-device companion composes only from approved text and never invents quotations.
- **Reduced motion and dark mode are respected.** The lamp stops pulsing under reduced motion. Theme follows the phone unless changed in Settings.

## What is built

First-app capabilities from the feature catalogue that are implemented:

- Interactive introduction with a skip, branching questions, back and resume, and an editable starting plan
- An interactive first practice that reads with the phone in hand
- Today: one experiment, a reason grounded in what the person wrote, alternatives, and "why this?"
- Practice runner: timers that survive backgrounding, urge ratings, intentions, written reflections, early stop, private stars
- Pause: start a practice, or record an independent return (before, during or after the action)
- Replay: capture moments, rate them, delete them, and load or remove a sample journey
- My map: weekly review, pattern cards with evidence and exceptions, a graph, and a timeline
- Guide: source-grounded replies with "why do you suggest this?" and a practice to start from the reply
- Settings: day window, quiet hours, frequency, discreet previews, vibration, pause-all, theme, haptics, consent, export, full deletion
- Local, offline-first notifications with a fixed lock-screen line when discreet previews are on

## What is not built, or is limited

- **Screen insights (Android usage access) are not implemented.** This needs a native module. Settings says so plainly, and a manual route exists in Capture.
- **Adaptive challenges (7, 14 or 21 day sequences), reminder taper, and the weekly awareness timeline** are not built.
- **Memory controls** exist as a consent switch only. Approving individual facts for reuse is not built.
- **Voice reflection, widgets, NFC, wearables, community features and multilingual content** are future items in the catalogue and are not built.
- **Attributed lessons need review before release.** The Ouspensky and Krishnamurti lessons in `src/domain/lessons.ts` are plain-language paraphrases written from general knowledge. They have not been checked against the linked sources. Read each source and correct the paraphrase before shipping. No quotations are used anywhere.
- **Lesson library is small** (11 lessons). It is meant to grow through review, not generation.

## Verification

Checked in the build environment:

- TypeScript typecheck passes (`npm run typecheck`).
- 29 domain unit tests pass (`npm test`). They cover quiet hours across midnight, the logical day boundary at 16:00, cue spacing and daily caps, pattern derivation and deletion, rejected-link exclusion, today's choice, the weekly review's "one observation" rule, retrieval, the no-cause wording, catalogue integrity, and the attribution rule for lessons.
- The Android bundle builds through Metro (`npx expo export --platform android`), 1,392 modules, Hermes bytecode produced.
- `expo prebuild --platform android` succeeds and produces the expected package id and notification permission.
- The companion service answers `/health`, returns 404 for unknown routes, and returns 503 without a key so the app falls back.

Not verified:

- **No APK was produced.** The build environment had no Android SDK, and the Gradle distribution host was blocked. Build with EAS, as above.
- **Not run on a device or emulator.** Layout, animation feel, touch targets, dark mode and screen reader behaviour are unchecked on real screens.
- **Notifications** were not observed being delivered, tapped or routed to the practice.
- **SQLite migrations and persistence** were not exercised on a device. Their logic is not covered by tests.
- **The remote AI path** was not exercised with a real key.
- **Lint** has not been run. `expo lint` needs an ESLint configuration that is not set up yet.
- **Haptics and the timer's background behaviour** need on-device confirmation.

## Release checklist

1. Review and correct the attributed paraphrases against their sources.
2. Run through the walkthrough: first open, skip, resume mid-form, a practice interrupted and resumed, a notification opening the right practice, a day crossing midnight, export, selective deletion, full deletion, and an empty state.
3. Test with notifications denied, with the phone offline, and with AI sharing on and off.
4. Check small and large phones, dark mode, large text, and reduced motion.
5. Decide whether to add the companion service to a host, and supply its key server-side only.
