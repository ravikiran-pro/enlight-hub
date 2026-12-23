# Launch preparation

Nothing here has been submitted or published. It is ready for the day you decide to.

## The order that costs least

1. Use it yourself for 14 days (Today → Try something over several days → 14 days).
2. Give it to 12 to 20 people you know. Google asks new personal accounts for a closed test with at least 12 people for 14 days in a row before an app can go public, so this trial counts twice if you run it through Play.
3. Read their summaries (Settings → Share a summary in numbers), not only their praise.
4. Then decide about stores, payment and investors.

## Before anyone else gets it

- [ ] The phone checks in EXPO_SETUP.md are done
- [ ] A fluent Tamil reader has read `src/i18n/ta.ts`, first of all the care page
- [ ] Someone who speaks each language has checked the phrases in `src/domain/care.ts`
- [ ] You have read the 12 teacher lessons beside their sources and approved or removed each one
- [ ] The app name is free to use. "Return" is a common word: search the stores and the trademark register
- [ ] A privacy policy is on a public web page. The app's own privacy page is a good first draft

## Store text

**Name:** Return: notice and come back

**Short description (80 characters at most):** A private companion for noticing habits and trying a different response.

**Full description:**

> You finish a reply, and twenty minutes later you are still scrolling. Return is about the moment in between.
>
> Write down a moment in a few words. Return shows how your moments connect, in your own words, and always as a question. Then it offers one small thing to try: a pause after sending, a minute with nothing to do, a walk without the phone.
>
> • Short practices for urges, attention, listening, body and breath
> • A map of your own patterns that you can correct
> • Experiments of 1, 7, 14 or 21 days, ending without reminders
> • Reminders you can answer without opening the app
> • Voice notes, a quiet half day, and questions for looking inward
> • English and Tamil
>
> No streaks, no scores, no ads, no account. What you write stays on your phone.
>
> Return is not therapy or medical care.

**தமிழ் சுருக்கம்:** பழக்கங்களைக் கவனிக்கவும், வேறு விதமாகச் செயல்பட்டுப் பார்க்கவும் ஒரு தனிப்பட்ட துணை.

**Category:** Health & Fitness, or Lifestyle. Health & Fitness brings extra questions about health claims. Lifestyle is simpler and also true.

## Google Play: Data safety

Google does not count data that never leaves the phone as collected. Answer for the version you upload.

| Question | Without the service | With the AI guide and circles |
| --- | --- | --- |
| Collected? | No | Yes: messages in the app (a question, only when sent), an app-made random id, a chosen name (circles) |
| Shared? | No | Check with your AI provider's terms: it handles the question for you as a service provider |
| Optional? | – | Yes, both |
| Encrypted on the way? | – | Yes, if the service address starts with https |
| Can people ask for deletion? | Delete everything in the app | The same button also removes the id and circle membership |

**Usage access** (`PACKAGE_USAGE_STATS`): Google wants a reason that makes sense to the person, and an app that works without it. Text to use: "Shows the person, only on their phone and only if they turn it on, how long apps were open, so they can compare it with what they meant to do. Never sent anywhere. The app works fully without it."
If this slows the review, remove the permission from `modules/return-device/android/src/main/AndroidManifest.xml` for the first release.

**Other forms:** no ads; target age 18 and over, because of circles and the inward questions; health declaration: not a medical app.

## Apple

- App Privacy: "Data Not Collected" without the service. With it: User Content and Identifiers, not linked to the person, not used for tracking.
- Encryption: standard https only, already declared in `app.json`.
- Circles have names written by people, so Apple expects a way to report and block. Both are there. You must read the reports (`reports` in the circles file) within a day.
- Needs a paid Apple developer account. Widget, shortcuts, time in apps and NFC stickers are Android only today.

## Signing

Let Expo create and keep the Android key at the first production build, and download a copy (`npx eas-cli@latest credentials`). Turn on Play App Signing. Losing the key without either means never updating the app again. Never put a key file in the repository.

## Payment: a proposal, with no code yet

- Free for good: writing, map, all practices, reminders, export, the care page. People's own data is never behind a payment.
- Paid, about the price of a coffee each month or once a year: the AI guide and circles, because those are what cost you money.
- Pay what you want: a "support Return" page. Inside the apps this must go through Google's and Apple's own payment systems, or their approved alternatives. A link to a donation page can lead to a rejection.
- What the AI costs with today's default model (0.10 and 0.50 US dollars per million tokens): one question is about 2,500 tokens in and 300 out, or 0.0004 dollars. Thirty questions a day for a month is about 0.36 dollars for a very busy person. Hosting will cost more than AI.

Start charging after the trial shows that people come back in week three.

## What to show an investor

Not downloads. Of the people who finished 14 days: how many noticed on their own more often in the last four days, without reminders, than in the first three. The app counts exactly that. If the number is good, it is a rare thing to be able to show. If it is not, you want to know before they do.
