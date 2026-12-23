# Return

A private companion for noticing a habit, trying a different response, and seeing what changed. No streaks, no scores, no account. What a person writes stays on their phone.

Expo SDK 58, React Native 0.88, Expo Router, SQLite. English and Tamil. Android first; the shared code also runs on iOS. (The repository is called `enlight-hub`; the app is called Return.)

## Start

Node 22.18 or newer.

```bash
npm install
npx expo start          # scan the code with Expo Go
npm test
npm run typecheck
npm run preview:web     # one HTML file to look at in a browser
npm run server          # optional: AI guide and circles
```

- [Run it on your phone](docs/EXPO_SETUP.md)
- [How we test and fix](docs/TESTING.md)
- [Launch preparation](docs/LAUNCH.md)

## What is in it

| Part | Contents |
| --- | --- |
| First open | A twelve-second opening that can be skipped, questions that branch with the answers, a plan to confirm |
| Today | One practice with a reason from the person's own words, the running experiment, one evening question, one look back a month later |
| Pause | 35 practices by situation, sequences the person puts together, a quiet half day, "I noticed on my own" |
| Replay | Moments in the person's order, follow-up questions, voice notes, themes |
| My map | Patterns with evidence and exceptions, in the person's own words; a weekly review that alternates between a plain list and a pattern; when they noticed |
| Guide | Answers on the phone from approved lessons, or from an AI service after a full preview |
| Experiments | 1, 7, 14 and 21 days, ending without reminders |
| Care | A check on the phone, in several Indian languages, that offers people to talk to |
| Data | Export, restore, delete everything, a summary in numbers, a problem report |
| Android extras | Time in apps, widget, shortcuts, NFC stickers. These need an own build |
| Service | AI replies with limits for each phone and month, and circles |

## How it is organised

```
src/app/          screens (Expo Router)
src/components/   shared pieces
src/domain/       the rules. No React Native here, so all of it can be tested
src/data/         SQLite: numbered migrations, reads and writes, export and restore
src/services/     notifications, sound, voice, files, the service, Android extras
src/i18n/         the English sentence is the key; ta.ts holds Tamil
modules/          optional Kotlin module
plugins/          adds the NFC filter to the Android project
server/           the service. Plain Node, nothing to install
scripts/          browser preview, list of sentences to translate
__tests__/        one file for each module, on a real SQLite database
```

Common changes:

- **A practice:** add an entry in `src/domain/practices.ts` and name it in `situations.ts`. No new screen is needed.
- **A sentence:** write it in English where it is used. `npm test` then lists it as missing in `ta.ts`.
- **A table:** add a migration in `src/data/db.ts` and its name to `TABLES`. Export, restore and deletion follow. Never change an old migration.
- **A lesson that names a teacher:** stays hidden until someone reads it beside its source and sets `approvedBy` in `teachings.ts`.

## Rules the code keeps

- Patterns are worked out from moments each time and never stored. Deleting a moment removes its trace everywhere, including guide replies.
- A pattern is an observation with a count and its exceptions, never a cause. Time in apps is never evidence.
- What the person sees in the AI preview is the same object that is sent. Moments are never in it.
- Words that sound like danger never reach a model, on the phone or on the service.
- Keys live only in the service's environment.

## What has been checked, and what has not

Checked: the type checker and all tests; every screen in a browser, in English and Tamil, light and dark, small screen and reduced motion; the Android bundle and the generated Android project.

Not checked:

- **Nothing has run on a real phone yet.** Notifications and their buttons, vibration, sound with a locked screen, and recording need the list in [EXPO_SETUP.md](docs/EXPO_SETUP.md).
- **The Kotlin module has never been compiled.**
- **The AI service has never talked to a real model.** It is tested with invented replies.
- **The Tamil, and the danger phrases in every language but English, need a fluent reader.**
- **The 12 teacher lessons** wait for approval.

`Checks` in GitHub Actions is started by hand, because the account is locked over billing. The same checks run with `npm test` and `npm run typecheck`.
