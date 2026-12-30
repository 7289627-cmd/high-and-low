# Notes for the store reviewers

Checked against branch `release-web` on December 25, 2026. The parts about blocking, reporting and the first duel are for the second update (`team/hl-next2`); the terms step is only on `team/hl-next3`, which contains that update. None of them are in `release-web`: do not send this text with a build made from there.

## Only you can answer these

1. **Name and phone number for Apple's contact box.** Apple asks for a name, an email and a phone number starting with + and the country code. [Apple: version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information)
2. **Is the "I agree" step for the Terms in the build you submit?** It is built on `team/hl-next3`. If you submit an older build, delete the sentence about it below.
3. **Trader status in both stores.** See risk 6. Google's deadline is February 1, 2027.
4. **Is the Supabase project awake on the day you submit?** Only you can see the dashboard.

The text below is for the iPhone app without ads. Google Play has no such box. The Android release of December 29, 2026 has ads, twenty hats and a one-tap report; change ADS and PLAYER SAFETY below if the next iPhone build has them too.

The support email is filled in: support@liquidhorizongame.com. It is the one on the live support page.

## Text to paste

For App Store Connect, "Notes" under App Review. The limit is 4,000 bytes. [Apple: version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information)

In Play Console, choose that nothing in the app is restricted. There is no login to explain. [Google: app content](https://support.google.com/googleplay/android-developer/answer/9859455)

<!-- review-text -->
```
High & Low is a number guessing game for two to six players. There is no account and no login, so no demo account is needed. Internet is required.

START A DUEL
1. Open the app. The first time, one screen asks you to agree to the Terms and Privacy Policy. Tap "I agree". Then tap Play. A nickname is optional.
2. The number picker opens at once. An opponent joins while you pick, within about 12 seconds. If no other player is waiting, a computer player takes the seat. Since 1.0.12 these computer players carry the mark BOT before and during the match. The "i" button on the home screen, the privacy policy and the store description say so too. These matches count for rating.
3. Pick a secret number and tap "Lock it in". A wheel picks who goes first. In the very first duel on a device against a computer player there is no wheel, and you go first.
4. On your turn tap HIGHER or LOWER, set a number and tap Ask. When 10 or fewer numbers are left, pick one. A right guess knocks the other player out with a short slapstick cartoon (anvil, piano, banana peel and so on). There is no blood.

SEE A FRIENDS ROOM ON ONE PHONE
Go back to the home screen and tap "Play with friends". A room opens with a code and a QR code. Tap "+ Add a bot", then "Start game". Bots added this way carry a BOT tag. With two phones, tap "Play with friends" on both and type the first phone's code into the second.

PLAYER SAFETY
New players agree to the Terms before they can enter a nickname. The Terms forbid offensive names and harassment. There is no chat. Players can send six fixed reactions. The only text other players see is a nickname of up to 12 characters, and offensive names are replaced with "Bean". In every game against other people, and on its result, a flag opens Block and Report by email. Block hides that player's name and reactions on this device, and Play does not match the two again. Report by email opens the player's own mail app with the shown name, the room code and the time, addressed to support@liquidhorizongame.com. The same address is on the Support page inside the app.

ADS
This build shows no ads.

There is nothing to buy in the app. Coins and hats come only from winning.

Privacy, Terms and Support are under the "i" button. Contact: support@liquidhorizongame.com
```

## What could go wrong, most likely first

### 1. Nicknames and blocking

Apple wants four things when players can see each other's words: a filter, a way to report, a way to block, and contact details. [Apple guideline 1.2](https://developer.apple.com/app-store/review/guidelines/#1.2)

Google also wants players to accept the terms before posting, and an in-app block button when two players meet one on one. [Google: user-generated content](https://support.google.com/googleplay/android-developer/answer/9876937)

| Asked for | Today |
|---|---|
| Filter | Yes. Strict in Play, lighter in friends rooms |
| Report | Yes. One tap sends us the shown name. By email too, for longer stories |
| Block | Yes, on this phone. It follows a random ID, so a reinstalled app counts as a new player |
| Contact | Yes. Email on the Support page |
| Accept terms first (Google) | Yes in store builds from `team/hl-next3`. One tap the first time the app opens, for everyone, also people who played before. The Terms are in English only |

Neither page says whether a short nickname alone counts. Somebody has to read the support mailbox, or reports go unanswered. `safety.md` has the details and what is still open.

### 2. Computer players that look like people (settled: marked BOT since 1.0.12)

Apple bans misleading features and wants new features described in the notes. [Apple guideline 2.3.1](https://developer.apple.com/app-store/review/guidelines/#2.3.1) The text above says it openly. Leave that part in.

### 3. "It is just a website"

Apps must be more than a repackaged website. [Apple guideline 4.2](https://developer.apple.com/app-store/review/guidelines/#4.2) In your favour: the game, sounds and languages are inside the app, it has haptics, and online rooms are the point of it. Say this only if they ask.

### 4. Another high-low game

Apple turns down apps that cannot be told apart from what is already there. [Apple guideline 4.3](https://developer.apple.com/app-store/review/guidelines/#4.3) Several games have "High" and "Low" in the name. Friends rooms and the twelve knockouts are what makes this one different, so show them first.

### 5. Ads

- Apple: the ad must fit the age rating, be clearly an ad, have a close button that is easy to hit, and there must be a way to report a bad ad. [Apple guideline 2.5.18](https://developer.apple.com/app-store/review/guidelines/#2.5.18) The Support page has "Report an ad".
- Google: no full-screen ad during play or at the start of a level. It must close within 15 seconds, unless it does not interrupt anything, such as after a score screen. [Google: ads policy](https://support.google.com/googleplay/android-developer/answer/9857753) Ours opens after the knockout and before the result.
- Google also warns against too many ads. [Google: interstitial guidance](https://support.google.com/admob/answer/6066980) Ours: none in the first four rated duels, then at most every second one, three minutes apart, eight a day, never on a new hat or rank, never in friends rooms.

### 6. Dates and declarations

- **Google trader status by February 1, 2027.** Missing it can block updates and remove the app. From March 1, a personal account that is a trader has its address and phone number shown to everyone. Income from ads points towards trader. [Google: trader status](https://support.google.com/googleplay/android-developer/answer/17594752)
- **Apple trader status** has to be declared even if you do not sell in the EU. [Apple: trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements)
- **Google testers.** A personal account made after November 13, 2023 needs 12 testers opted in for 14 days in a row, then you apply. The answer usually takes 7 days or less. [Google: testing requirement](https://support.google.com/googleplay/android-developer/answer/14151465)

### 7. Forms that must match the build

- **Privacy.** Both stores want the data the ad company collects listed too. [Apple: app privacy](https://developer.apple.com/app-store/app-privacy-details/), [Google: data safety](https://support.google.com/googleplay/android-developer/answer/10787469) The iPhone app sends no play statistics. The Android app does. So the two forms are not the same. See `privacy-answers.md`.
- **Age rating.** Every match ends in a cartoon knockout, so "frequent cartoon violence" is the honest answer. Apple gives that 13+. [Apple: age ratings](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions)
- **Privacy policy** must be linked in the store and inside the app. [Apple guideline 5.1.1](https://developer.apple.com/app-store/review/guidelines/#5.1.1) It is under "i".

### 8. The online service must be running

Apple asks you to have it live during the review. [Apple: before you submit](https://developer.apple.com/app-store/review/guidelines/#before-you-submit) Before you submit, play one friends room between two phones. If the service is down, Play still gives a match against a computer player, but friends rooms cannot connect.

## Short answers if a reviewer writes back

- **Is the opponent real?** In Play, a computer player takes the seat if nobody else is waiting. The "i" button, the privacy policy and the store text say so. In friends rooms, added bots carry a BOT tag.
- **Can players chat?** No. One nickname and six fixed reactions.
- **Is there an account?** No. Rating, coins and hats stay on the phone.
- **What does the app send?** To other players in the same game: nickname, look, rating, coin count, moves and reactions. On Android it also sends play statistics with a random id. With ads on, Google's ad service collects its own data.
- **Is it for children?** No, 13 and up.
- **Is the wheel gambling?** No. It only shows who goes first.
