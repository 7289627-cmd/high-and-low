# Store listing: High & Low

The Google text was checked against the Android release build on December 29, 2026. Every claim below was read in the game's code. That build has twelve knockouts, twenty hats and ads. The iPhone text is older and says nothing about ads: see `ios-metadata.py` before the next iPhone build.

The text below belongs to version 1.0.12, which marks every computer player BOT. Put it in Play Console together with that version, not before: up to 1.0.11 they were not marked.

Settled by the release order of December 29, 2026: this text and the five pictures replace what was saved in Play Console on Nov 16. That text told players they could pay to remove ads and could run out of hearts, and the first picture said "Wrong guesses hurt". None of it is true.

## Google Play, English

The languages line is true from Android build 7 on. Do not use this text with build 3.

### Title (30 characters or fewer)

<!-- play-title -->
```
High & Low: Number Duel
```

### Short text (80 characters or fewer)

<!-- play-short -->
```
Guess your friends' secret numbers. Every right guess is a cartoon knockout.
```

### Full text (4,000 characters or fewer)

<!-- play-full -->
```
Your friend is hiding a number. Work out what it is, and a grand piano might land on them.

High & Low is a number guessing party game for two to six players. Everyone picks a secret number. On your turn, ask "higher or lower?" and rule out the numbers it can't be. When ten or fewer are left, pick one. Get it wrong and the game goes on. Get it right and they're out, in front of the whole room. Last bean standing wins.

PLAY WITH FRIENDS

Open a room and you get a four-letter code and a QR code. Read out the code, let people scan, or send the invite link. Friends who don't have the app can open the link and play in their browser.

Play on the same sofa or in different cities. If you're short of people, add bots. You choose the range, from 1 to 100 all the way to 1 to 100,000, and whether there's a turn timer. Friends rooms don't affect anyone's rating.

TWELVE CARTOON KNOCKOUTS

An anvil. A grand piano. A banana peel. A grumpy thundercloud. A giant calculator. A number monster with an appetite. A runaway snowball. A patient icicle. A snowman who isn't one. One bean rides a firework into space, one melts into a puddle, and one gets pumped up until it pops. Each knockout has its own animation and sounds, and everyone in the game sees it.

RATED DUELS

Tap Play for a one-on-one match. A win on a bigger range is worth more rating. Climb from Rookie to Mastermind.

If nobody else is waiting, a computer player takes the empty seat. It's marked BOT before and during the match, and those matches count for your rating too.

DRESS YOUR BEAN

Pick from six colors and twenty hats. Six hats are open from the start, and winning unlocks the rest, from a crown to a rubber duck to a live volcano. Wins and your first game of the day earn coins for powers: peek at whether a number is odd or even, ask twice, block a hit, freeze the next player, or pull everyone into a showdown.

GOOD TO KNOW

• You need an internet connection.
• There's no account and no sign-in. Type a nickname and play.
• The people you play with can see your nickname, so don't use your real name.
• There's no text chat, just six quick reactions. You can block or report any person you play with.
• The game is free and shows some ads between rated duels. The ads are rated for everyone and not personalized. There's nothing to buy.
• Play in English, Spanish, French, Portuguese, Indonesian, Japanese, Korean, Hindi, Arabic, or Simplified or Traditional Chinese.
```

## App Store, English

The Apple text lives in `dev/app/scripts/ios-metadata.py` and was written for the current game. Translations are in `apple-localizations.json`. Neither mentions paying for anything.

Two things to change before you submit:

- **Drop "bluff" from the keywords.** Your phone answers for you, so nobody can bluff. Also drop "number" and "duel", which are already in the name.
- **Lead with friends rooms** if you like the Google text better. The Apple text starts with rated duels.

Keywords that fit in 100 characters:

<!-- apple-keywords -->
```
guess,guessing,friends,party,multiplayer,secret,beans,deduction,logic,online,quick,funny,higher
```

## Rules this text follows

- Google title 30, short text 80, full text 4,000 characters. [Google: set up your app](https://support.google.com/googleplay/android-developer/answer/9859152)
- No emoji, no ranking claims, no prices or offers, no unnamed quotes, and the text must describe the app correctly. [Google: metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842)
- The game is for 13 and up. Google may reject a listing with youthful animation when children are not the audience, so never write "kids", "family" or "all ages". [Google: target audience](https://support.google.com/googleplay/android-developer/answer/9867159)
- Apple name 30 characters, promotional text 170, keywords 100. [Apple: product page](https://developer.apple.com/app-store/product-page/)
- Apple description 4,000 characters; each keyword longer than two characters; do not repeat the app name in keywords. [Apple: version information](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information)
- Apple keywords must describe the app. [Apple guideline 2.3.7](https://developer.apple.com/app-store/review/guidelines/#2.3.7)

## Pictures

**Google Play.** Needs 2 to 8 phone screenshots. At least 3 upright ones of 1080 x 1920 or larger let Google feature the game. Icon 512 x 512, banner 1024 x 500. [Google: preview assets](https://support.google.com/googleplay/android-developer/answer/9866151)

**App Store.** 1 to 10 iPhone screenshots. The 6.9-inch set (1320 x 2868) is in `english/iphone69/`. No iPad pictures, because the app is iPhone only. [Apple: screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) Apple wants pictures fit for a 4+ rating even though the game is rated higher, so no nasty-looking knockout. [Apple guideline 2.3.8](https://developer.apple.com/app-store/review/guidelines/#2.3.8)

### The five English pictures

Upload the numbered files in order: `english/iphone69/` to Apple (1320 x 2868) and `english/android/` to Google Play (1080 x 1920). Make them again with `python3 build.py && python3 store/make_screens.py`; the captions live in that script. They replace the older pictures in `shots/`.

| # | Caption | What the picture shows |
|---|---|---|
| 1 | Higher or lower? | Asking "Is it HIGHER than 7,363?" with the slider |
| 2 | Right guess? Splat! | Maya guessed 7,421 correctly and a piano lands on Theo |
| 3 | Play with friends | A friends room with its code, QR code and players |
| 4 | Pick a secret number | The number slider and "Lock it in" |
| 5 | Dress your bean | Colors and hats |

Do not show a made-up player count, a leaderboard or a "#1" claim, and do not redraw emoji in Apple's style.

## Where each claim comes from

| Claim | Code |
|---|---|
| Two to six players | `lobbyHTML` and `hostTick` in `dev/src/main.js` |
| Guess at ten numbers or fewer; a wrong guess only crosses it out | `zone` and `resolve` in `main.js` |
| Code, QR code, invite link that opens the website | `lobbyHTML`, `qrHTML`, `inviteURL` in `main.js` |
| Every computer player is marked BOT, and the "Finding a match" screen says a bot steps in when nobody is free | `botTag`, `findingHTML`, `lobbyHTML`, `addFillBot` in `main.js` |
| Twelve knockouts, each with its own animation and sounds | `DEATHS`, `SCENES`, `DEATH_SFX` in `base.js`, three in `later/winter.js` |
| Rating, ranks, bigger ranges pay more; friends rooms unrated | `RANKS`, `MODES`, `eloApply` in `rating.js` |
| Six colors, twenty hats, fourteen unlocked by wins | `COLORS`, `HAT_NAMES` in `base.js`, `HAT_NEED` in `main.js` |
| Five powers paid with coins from wins and from the first game of the day | `pwDefs`, `pwEarn` in `powers.js`, `stDaily` in `streak.js` |
| Six reactions, no chat | `TAUNTS` in `main.js` |
| Some ads between rated duels: none in the first four, then at most every second one, three minutes apart, eight a day | `due` in `ads.js` |
| Block or report anyone | `openRep` in `main.js` |
| Eleven languages | `dev/src/i18n.js`, `dev/src/locales/` |

Do not claim: "no data collected", "no ads", "offline play", "real opponents only", or any player count.
