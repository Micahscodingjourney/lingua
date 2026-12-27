# Lingua on iPhone: build, test and ship

This is the step-by-step guide for getting Lingua onto the App Store. It assumes no Xcode experience. Steps marked **(once)** you only ever do one time.

## How the app works (30-second version)

The iOS app is a thin native shell (Capacitor) that opens the live Lingua website. Everything you change in the web app shows up in the iPhone app as soon as the website deploys, with no new App Store review. You only rebuild and resubmit the app when something in `ios/`, `capacitor.config.ts` or a native plugin changes.

The shell adds what a website can't do on iPhone: Sign in with Apple, a proper Google sign-in sheet, Taptic Engine haptics while tracing, daily reminders, and an offline screen.

## What you need

| Thing | Cost | Notes |
| --- | --- | --- |
| A Mac on macOS Tahoe 26.6 or newer | | Current Xcode (27.x) needs it. Apple requires uploads built with Xcode 26 or newer. |
| Xcode | free | Mac App Store. About 10 GB. |
| Node.js 24 LTS | free | [nodejs.org](https://nodejs.org), "LTS" installer. The Capacitor CLI refuses older versions. |
| Apple Developer Program | $99/year | Needed for TestFlight and the App Store. Not needed for the Simulator. |
| The website deployed at a public `https://` address | free tier is fine | Step 1. |

Check your Node version in Terminal (Applications › Utilities › Terminal):

```bash
node -v   # should print v24.something
```

## 1. Put the website online (once)

The app loads the website, so it has to be reachable from any phone. Vercel is the simplest host for Next.js.

1. Go to [vercel.com](https://vercel.com), choose **Sign up › Continue with GitHub**.
2. **Add New › Project**, pick `lingua`, click **Import**.
3. Before clicking Deploy, open **Environment Variables** and add the values you have in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ANTHROPIC_API_KEY`
   - `GOOGLE_VISION_API_KEY` (optional: sharper word outlines when tagging photos)
4. v2 lives on `v2/m1-strip-v1` until PR #2 merges. Either merge #2 first, or after the first deploy go to **Settings › Git › Production Branch** and set it to `v2/m1-strip-v1`, then **Deployments › Redeploy**.
5. Note your address, e.g. `https://lingua-abc123.vercel.app`. Open it on your phone and sign in with Google to check it works.

Then tell Supabase about the new address (**Supabase dashboard › Authentication › URL Configuration**):

- **Site URL**: your Vercel address.
- **Redirect URLs**, add both:
  - `https://YOUR-ADDRESS/auth/callback`
  - `lingua://auth/callback` (the iOS app's Google sign-in returns here)

Finally, put the address in `capacitor.config.ts` (the `appUrl` default) in a small PR, so every build uses it.

## 2. Run the app in the Simulator (free, no Apple account needed)

In Terminal, from the `lingua` folder:

```bash
git pull
npm ci
npm run ios:sync    # prepares the Xcode project
npm run ios:open    # opens Xcode
```

In Xcode:

1. Wait for "Indexing" and "Resolving packages" at the top to finish (first time: a few minutes).
2. At the top of the window, click the device name next to **App** and pick a simulator, e.g. **iPhone 17 Pro**.
3. Press **▶** (or `Cmd`+`R`). The Simulator opens with Lingua.

Google sign-in works in the Simulator. Sign in with Apple needs a real Apple ID signed in under the Simulator's **Settings** app, and the paid account from step 3.

To point the app at your Mac's dev server instead of the live site:

```bash
LINGUA_APP_URL=http://192.168.1.23:3000 npm run ios:sync   # your Mac's LAN IP
```

Run `npm run ios:sync` again without it before you build for TestFlight.

## 3. Join the Apple Developer Program (once)

1. Make sure your Apple ID has two-factor authentication on (iPhone: **Settings › your name › Sign-In & Security**).
2. Go to [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll) and click **Start your enrollment**. Easiest path: enroll in the **Apple Developer** app on your iPhone.
3. Enroll as an **Individual**. Your legal name is shown on the App Store as the seller. (An organization needs a D-U-N-S number and takes longer.)
4. Pay $99. Approval usually takes a few hours, sometimes up to two days. You'll get an email.

## 4. Set up signing in Xcode (once)

1. Xcode › **Settings… › Apple Accounts** › **+** › sign in with your Apple ID.
2. In the left sidebar click the blue **App** project, then the **App** target, then **Signing & Capabilities**.
3. Tick **Automatically manage signing** and choose your name under **Team**.
4. **Bundle Identifier** is `com.micahscodingjourney.lingua`. Leave it unless Xcode says it's taken; if you change it, change `appId` in `capacitor.config.ts` and the Supabase Apple setting below to match.
5. Check **Sign in with Apple** appears in the capabilities list. If it doesn't, click **+ Capability** and add it.

## 5. Turn on Sign in with Apple in Supabase (once)

**Supabase › Authentication › Sign In / Providers › Apple**:

1. Toggle **Enable Sign in with Apple** on.
2. In **Client IDs**, enter `com.micahscodingjourney.lingua`.
3. Leave the secret key empty (the app uses native Sign in with Apple, which doesn't need one). Save.

## 6. Try it on your own iPhone (optional)

1. Plug the iPhone into the Mac with a cable, tap **Trust** on the phone.
2. iPhone: **Settings › Privacy & Security › Developer Mode** › on, restart when asked.
3. In Xcode pick your iPhone instead of a simulator and press **▶**.

## 7. Create the App Store listing (once)

1. Go to [App Store Connect](https://appstoreconnect.apple.com) › **Apps** › **+** › **New App**.
2. Fill in:
   - Platforms: **iOS**
   - Name: must be unique on the whole App Store. "Lingua" is probably taken; try **Lingua: Write Japanese**.
   - Primary language: English (U.S.)
   - Bundle ID: pick `com.micahscodingjourney.lingua` from the list
   - SKU: `lingua-ios` (private, anything works)
   - User access: Full Access
3. Click **Create**.

## 8. Upload a build and test it with TestFlight

Every upload needs a higher build number than the last one.

1. Xcode › **App** target › **General**: set **Version** (e.g. `1.0`) and **Build** (`1`, then `2`, `3`…).
2. Pick **Any iOS Device (arm64)** as the destination at the top.
3. **Product › Archive**. When it finishes, the Organizer window opens.
4. Select the archive › **Distribute App** › **App Store Connect** › **Distribute**. Accept the defaults.
5. In App Store Connect › your app › **TestFlight**, the build appears after 10 to 30 minutes of processing.
6. Under **Internal Testing** click **+**, make a group (e.g. "Me"), add yourself.
7. Install the **TestFlight** app on your iPhone, sign in with the same Apple ID, and install Lingua.

What to check on the phone:

- [ ] Sign in with Apple, and Continue with Google, both land on the dashboard
- [ ] Trace あ: you feel a tick per stroke and a buzz on a wrong stroke
- [ ] Immerse › Phrase cards › learn a round: iOS asks once for the microphone and speech recognition, and a card turns over when you say its phrase. Say at least four in a row: some iOS versions stop hearing after the first (see `lib/speech/listen.ts`)
- [ ] Turn on Daily reminder for two minutes from now, lock the phone, wait
- [ ] Airplane mode, reopen the app: the offline screen shows; turn Wi-Fi back on, tap Try again
- [ ] Dashboard › Account › Delete account with a spare Google account

## 9. Fill in the listing and submit for review

In App Store Connect › your app:

**App Information**
- Subtitle: e.g. "Trace kana and kanji stroke by stroke"
- Category: Education
- Age Rating: answer the questionnaire ("None"/"No" to everything except **Advertising**: YouTube's player can show ads in films)
- Privacy Policy URL: `https://YOUR-ADDRESS/privacy`

**App Privacy** › Get Started. Answer "Yes, we collect data", then tick:
- Contact Info › **Email Address** and **Name**: App Functionality, linked to the user, not used for tracking
- Identifiers › **User ID**: App Functionality, linked, not tracking
- User Content › **Other User Content** (traced strokes, answers, pasted transcripts): App Functionality, linked, not tracking
- Usage Data › **Product Interaction** (films opened and where you stopped): App Functionality, linked, not tracking
- Everything else: not collected. That includes audio: the phone turns speech into text, and Lingua only uses the text to check the answer

**Version page (1.0 Prepare for Submission)**
- Screenshots: at least 3 at 6.9-inch size. Easiest: run the **iPhone 17 Pro Max** simulator and press `Cmd`+`S` on the path, a lesson, and the sign quiz (saves 1320 × 2868 PNGs to the Desktop).
- Promotional text, Description, Keywords (e.g. `japanese,hiragana,katakana,kanji,writing,JLPT,stroke order`)
- Support URL: `https://YOUR-ADDRESS/support`
- Build: pick the TestFlight build
- **App Review Information**: no demo account needed (reviewers can use Sign in with Apple). Paste this in Notes:

  > Lingua teaches Japanese handwriting. Sign in with Apple or Google. Native features: Sign in with Apple, Taptic Engine feedback while tracing characters (Home › Free writing), speaking practice with speech recognition (Immerse › Phrase cards), daily practice reminders via local notifications (dashboard card), offline screen, and in-app account deletion (Dashboard › Account). Watch in Japanese (Immerse tab) plays public YouTube videos that the learner picks, in YouTube's own embedded player: nothing covers it, nothing is downloaded, and nothing is charged or rewarded for watching. The three short scenes on that page are our own work. The microphone is only for checking spoken answers, and recordings are never kept.

- Pricing and Availability: Free. For EU countries, App Store Connect asks you to declare whether you're a "trader" under the Digital Services Act; answer it, or untick the EU countries for now if you're unsure.

Click **Add for Review**, then **Submit**. Reviews usually take a day or two. If Apple rejects it, paste the message into the project chat and we'll fix it.

## Updating the app later

- **Web changes** (lessons, UI, fixes): just deploy the website. The app picks them up next launch.
- **Native changes** (anything in `ios/`, new Capacitor plugins, `capacitor.config.ts`): `npm run ios:sync`, bump **Build**, archive and upload again (step 8), then submit the new version.
