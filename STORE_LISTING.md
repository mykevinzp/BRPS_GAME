# Store listing and release notes

## Listing text

**App name:** Bomb, Rock, Paper, Scissors
**Short description (80 characters max):** A fast reflex game: play the computer or a friend, with a bomb twist.
**Category:** Games > Casual (or Puzzle)
**Full description:**

A reflex game about community security. Each move is a civic action:
Be alert, Report, Public education and Safety.

- Be alert beats Report and Public education, and loses to Safety.
- Play Player vs Computer, or Player vs Player on one device.
- Player vs Player: each player stops a fast-moving reel to lock in their move. Player 1 uses Space, Player 2 uses Enter, or tap the on-screen buttons.
- First to 3 round wins takes the match.
- Safety guidance: what to do if you see something, and how to report safely. Emergency number: 112.
- Track your matches, wins, rounds and best win streak.
- Sound effects and vibration, both can be turned off.
- Works offline once it has loaded.

No ads. No accounts. No in-app purchases.

**Content rating:** Everyone (no violence, no mature content). Complete the questionnaire in the Play Console.
**Privacy policy URL:** https://brpsgame.netlify.app/privacy.html

## Data safety (Google Play) answers

- Does the app collect or share user data? **Yes, a play count is shared with a third party (indiegames.ng).**
- Data type: device or other IDs / IP address, and app activity (game plays). Collected: yes. Shared with indiegames.ng: yes. Optional: no. Used for: analytics (play count).
- Settings and local stats stay on the device and are never sent off it.
- Is data encrypted in transit? Yes, the request uses HTTPS.
- Can users request deletion? Ask via the contact email in the privacy policy; indiegames.ng handles deletion under its own policy.
- Can users request data deletion? Yes, Settings > Reset stats, or clear the app's data.

## Android build (Trusted Web Activity)

The site is wrapped in an Android app with Bubblewrap. Run these on a computer with Node.js, Java 17 and the Android SDK (Bubblewrap can install the SDK for you):

1. `npm i -g @bubblewrap/cli`
2. `bubblewrap init --manifest https://brpsgame.netlify.app/manifest.json`
   Use package name `com.YOURNAME.brpsgame` and keep the generated keystore file safe.
3. `bubblewrap fingerprint` shows the SHA-256 of your signing key. Put it in `.well-known/assetlinks.json` (replace `REPLACE_WITH_YOUR_SIGNING_KEY_SHA256` and the package name), then redeploy so it is available at https://brpsgame.netlify.app/.well-known/assetlinks.json
4. `bubblewrap build` creates the `.aab` (Play upload) and `.apk` (testing) files.
5. Upload the `.aab` in the Play Console. Complete the store listing, content rating, data safety and target audience sections.
6. Google requires a closed test with testers before a new personal developer account can publish to production. Check the current rule in the Play Console.

Assets to prepare: 512 x 512 app icon (use icons/icon-512.png), feature graphic 1024 x 500, and at least 2 phone screenshots (portrait).

## Before release

- Replace the two placeholders on safety.html with verified Nigeria Police Force and NSCDC numbers from their official websites.
- Stores review public-interest and political content closely. Describe the app's purpose accurately, and if it is run with a government or NGO partner, say so in the listing and in the developer account.

## Before submitting to Apple later

Apple reviews are stricter about web-wrapped apps (guideline 4.2, minimum functionality). The features added in this version (settings, stats, rules, sound, haptics, offline mode) help. Native iOS wrapping (for example Capacitor) would need a Mac with Xcode and an Apple Developer account.
