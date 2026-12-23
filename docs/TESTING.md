# How we test and fix

1. Open **Check this phone** (on Today in every test version, or in Settings). Press, look, answer.
2. **Send the report** and paste it into the chat with Claude.
3. Claude fixes it and pushes to `main`.
4. The fix goes to the phone by itself. Open the app: **A new version is ready → Open it**, or **Check this phone → Get the newest version**. Nothing you wrote is lost.

## Set up once

1. Build and install the APK (see EXPO_SETUP.md). It must be built from a commit that contains `expo-updates`.
2. On expo.dev: Settings → Connections → GitHub → Connect. Then open the project **return** → Project settings → GitHub → connect `enlight-hub`.

After that, `.eas/workflows/update-phone.yml` sends every push on `main` to the phone. Updates and workflow minutes have a free monthly allowance.

Without step 2 the same thing works from the laptop:

```bash
git pull && npm install
npx eas-cli@latest update --channel preview --environment preview --platform android --message "newest"
```

## When a new APK is needed

Only when something native changes: a new Expo package, an Expo SDK upgrade, `plugins` in `app.json`, or the `modules` folder. Then raise `version` in `app.json` first, so an old APK never receives a program it cannot run.
