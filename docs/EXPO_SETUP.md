# Run Return on your phone

Everything here is free. You do not need an APK, a paid Expo plan or a store account.

## 1. On your computer, once

Install Node 22.18 or newer from nodejs.org, then:

```bash
git clone https://github.com/ravikiran-pro/enlight-hub.git
cd enlight-hub
npm install
```

## 2. On your phone, once

Install **Expo Go** from the Play Store. It must be the version for SDK 58, which is the one the store has now. On an older phone where the store offers another version, get it from expo.dev/go.

## 3. Each time

```bash
npx expo start
```

Open Expo Go and scan the QR code. The phone and the computer must be on the same Wi-Fi. If the phone cannot find the computer, use `npx expo start --tunnel`.

The app works only while this command runs. For everyday use without a computer you need your own build, see step 6.

## 4. What Expo Go cannot show

| Part | In Expo Go |
| --- | --- |
| Everything you write, practices, map, guide, Tamil, voice notes, reminders | Works |
| Time in apps, home-screen widget, long-press shortcuts, NFC stickers | Needs your own build. The app shows another way instead. |

There is an open report that some versions of Expo Go cannot make Android notification channels (expo/expo issue 53907). The app then uses the phone's default channel, so reminders should still come, but the vibration choice may not apply.

## 5. Check these on the phone

They cannot be tested in a browser. Ten minutes is enough.

- [ ] Settings → **Send a test cue**, lock the phone, and see it arrive.
- [ ] Tap **Noticed** on a reminder without opening the app. Open the app later: My map → Timeline should show it.
- [ ] Start a one-minute practice, lock the phone, and feel it vibrate at the end.
- [ ] Turn on the bell and the rain in a practice.
- [ ] Record a voice note, play it, and delete it.
- [ ] Turn on Tamil in Settings and read a few pages.
- [ ] Export everything, delete everything, and restore from the file.
- [ ] Turn on the phone's largest text size and "reduce motion", and look at Today and one practice.

If something is wrong: Settings → **Report a problem**, and send me the text.

## 6. Later: your own build

Only when you want the app without a computer, or the Android extras. A free Expo account has a limited number of builds each month.

```bash
npx eas-cli@latest login
npx eas-cli@latest init          # links this project to your account
npx eas-cli@latest build --platform android --profile preview
```

Expo offers to create the signing key: say yes, and it keeps it for you. When the build ends you get a link. Open it on the phone, download the APK and allow the install.

The cloud build leaves out `modules/return-device`, through `.easignore`, because that Kotlin has never been compiled. Everything except time in apps, the widget and the shortcuts is in the APK. To include them, remove `/modules` from `.easignore` and build again.

To build from GitHub instead of your computer: expo.dev → Settings → Connections → GitHub, then your project → Project settings → GitHub → connect `enlight-hub`.

## 7. Later: the AI guide and circles

Both need the small service in `server/`. The app is complete without it.

1. Make a **new** OpenAI key and set a spending limit in the OpenAI dashboard as well.
2. Host the repository on any service that runs Node 22.18, with the start command `npm run server` and a disk that keeps files. Point `RETURN_DATA` and `RETURN_CIRCLES` at that disk.
3. Type the key into the host's settings page as `OPENAI_API_KEY`. Never into the code, a commit or a chat.
4. Put the service's https address in `.env` as `EXPO_PUBLIC_RETURN_AI_URL` and start the app again.

The service stops at 5 US dollars a month and 30 questions a day for each phone. Change that with `RETURN_MONTHLY_USD` and `RETURN_PER_DAY`.
