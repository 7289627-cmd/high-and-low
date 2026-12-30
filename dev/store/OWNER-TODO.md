# Owner checklist: only you can do or decide these

Source tags in [brackets] are worker reports in `reports/`. Updated Nov 15, 2026; checked against branch `release-web` on Dec 25, 2026. The current phone test, store text and reviewer notes are in `RELEASE-CHECKS.md`, `listing.md` and `review-notes.md`, each with its own list of questions on top. Prices: always "check current price" on the official page.

## Status on Nov 16, 2026 (Google Play)
- App created: "High & Low: Number Duel", `com.highandlow.game`, free game, category Casual.
- All 10 App content declarations saved. Store listing saved (F icon, banner, 7 screenshots; icon and banner labeled AI-made).
- Closed testing track "Alpha": 148 countries, no EU/EEA. Testers: email list "Liquid Horizon Beta" (4). Feedback: support@liquidhorizongame.com.
- Release 3 (1.0.3), no-ads build, uploaded and **sent to Google for review on Nov 16**. Reviews usually finish within 7 days.
- Builds come from the GitHub workflow "Android build". Each signed bundle is also pushed to the `android-builds` branch.
- Still needed: 12 opted-in testers for 14 days, then apply for production. Trader status due Feb 1, 2027 (decide address first). Launch is non-EU for now.
- Apple (Nov 17): license agreement accepted. App id `com.highandlow.game` registered, app "High & Low: Number Duel" created in App Store Connect (Apple ID 6835591902). GitHub workflow "iOS build" signs on a cloud Mac and uploads to App Store Connect. Build 21 (1.0.21) uploaded Nov 19 and ready in TestFlight. Still to do in the console, unless you did it since: privacy answers, age rating, trader status. The game sells nothing, so the Paid Apps Agreement is not needed for it. Trader status not declared.
- Support email in use: support@liquidhorizongame.com (a game-specific domain is a later option). Legal pages live, governing law Michigan.

## 0. Before anything else
- [x] iPhone and Android builds are made in the cloud by the GitHub workflows. No Mac needed.

## 1. Accounts to create
- [ ] Apple Developer Program. Cost: check current price. Allow days for approval. Organization needs a D-U-N-S number (unverified). [a05]
- [ ] Google Play Console. Cost: check current price. Needs government ID and a card in your legal name. New personal accounts need 12 testers for 14 continuous days before production access, so start Android first. [a05]
- [ ] Google AdMob: one app per platform, one interstitial ad unit per platform, and a GDPR/UMP message under Privacy & messaging. Cost: check current price. [a04, a05]
- [ ] AdMob payment details, if you want to be paid for ads. The stores pay you nothing, because the game sells nothing. [a05]

## 2. Values to supply
- [x] Contact email: support@liquidhorizongame.com, live on the privacy, terms and support pages. [b05]
- [x] Governing law: Michigan, live in the terms. [b05]
- [x] Date on the legal pages: November 19, 2026. [b05]
- [ ] Your legal name or business name for the privacy page (it says only "independent developer"). [b05]
- [x] App id `com.highandlow.game`, store name "High & Low: Number Duel" (chosen Nov 15). Set in `app/capacitor.config.ts`.
- [ ] AdMob app ids (2) and interstitial ad unit ids (2). They go in the GitHub repository variables `HIGH_LOW_ADMOB_<PLATFORM>_APP_ID` and `HIGH_LOW_ADMOB_<PLATFORM>_INTERSTITIAL_ID`, not in the code. An ads build stops if one is missing. [a04]

## 3. Decisions (question, recommendation, detail)
- [ ] Seller identity: personal or organization? Recommendation: decide first, it changes the tester rule. Detail: `store/launch-checklist.md` 0.1. [a05]
- [x] App name: "High & Low: Number Duel".
- [x] Ads in the first Android release: yes (December 29, 2026). iPhone: not settled. The ads build asks Google for non-personalised ads and shows no tracking question. Detail: `store/privacy-answers.md` 3c. [a05, a04]
- [ ] Is the game directed at children? Recommendation: no, target 13+ (or 16+). Detail: `store/age-rating.md` section 4. [a04, a05]
- [ ] Cartoon violence answer: "Frequent" (Apple 13+) or "Infrequent" (9+, Apple may change it). Recommendation: Frequent. Detail: `store/age-rating.md`. [a05]
- [ ] Moderation: Apple 1.2 wants filter, report, block, contact. Today: a name filter, a one-tap flag that hides a player on your own phone only, an email on the support page, and no block. Recommendation: add block and a report that reaches you, or accept the risk. Detail: `store/review-notes.md` risk 1. [a05, a09, c04]
- [x] iPad: no. The iPhone build is iPhone only, and the build stops if that changes.
- [x] Portrait only, set by `configure-native.mjs`. [a01, a04]
- [ ] Keep the dark splash (#1E2240)? Recommendation: drop it unless you want dark mode, the game is light only. [b06]
- [x] App icon: concept F chosen Nov 14. Final set is in `store/icons/` and `store/launch/`. The website still shows the old icon until you say yes to pushing it. [g03, g04]
- [ ] Play statistics are kept with no end date. The privacy page says so honestly. Do you want an automatic delete after a set time? [b05, a05]
- [ ] Streak feature on or off (flag `streak`). Recommendation: off for launch; pros and cons in a18 report. [a18]
- [ ] Share feature on or off (flag `share`); caption has no store link yet. Recommendation: off until store links exist. [a19]
- [x] Music: menu is Snow Theme (slowed), in game is Children's March, both CC0 by Cleyton Kauffman. Chosen by you Nov 14.
- [x] Closing the app in the middle of a duel now costs the rating, and the player who stays gets the win. [a13]
- [ ] Hidden bot rating: weak players may face a bot rated up to 600 higher. Accept? [a13]
- [ ] Fake host / matchmaking spam / signed messages (server needed for a real fix). Recommendation: accept for launch. [a14]
- [ ] Reduce home-scene animations on low-end phones (visual change). [a10]
- [x] Powers use drawn icons now. The only emoji left are the six reactions. [a11, c04]
- [x] Hidden bots: settled by the rules check of December 29, 2026. Every computer player carries the mark BOT. [a05]
- [ ] Name filter word lists: review the hard calls (e.g. "Dick Van Dyke" is blocked in Play). Lists are in `src/names.js`. [a09]
- [ ] Legal review: liability cap, ratings reset, under-13 line vs EEA age 16, international transfers. Recommendation: have a lawyer look. [b05]
- [ ] Publish or hide the dev pages `site/deaths.html`, `site/sounds.html` (app build already excludes them). [a14, a04]

- [ ] Ads on a phone: `RELEASE-CHECKS.md` steps 19 to 22.
- [x] Rewarded ads: watch one to wear a locked hat for the day (Android release of December 29, 2026).
- [ ] Playable ad: confirm the simple higher/lower round is fine, then give the two store URLs (they go at the top of `store/playable/build.py`). Recheck each network's rules in its own preview tool before spending. Meta and TikTok also need a short video.
- [ ] Leaderboard: dropped Nov 15. Ratings stay on the phone only.

## 4. SQL to run in Supabase (your game's project only, never "liqhoz")
- [ ] 1. `supabase/events.sql` only if the `events` table does not exist yet. [a05]
- [x] (run Nov 15, result "Success") 2. `supabase/events_v2.sql`: allows the new events (`rated`, `share`, `report`, `qleave` and one unused one) and adds the funnel and retention views. Safe to rerun. Run before shipping. [b07, c04, a14]
- [ ] Build a scheduled delete for old `events` rows. [b05]

## 5. Things to listen to or look at (nobody has done this on a phone)
- [ ] Sound mix: tier levels, short-clip compensation and compressor are numbers only, never heard. `store/sound-levels.csv` has the measurements. [a07]
- [ ] Death scene sound sync: trimmed sounds start 14 to 109 ms earlier than before (d_buzz, k_zap). [a07]
- [ ] All nine death scenes with sound, especially piano, banana, calc, chomp, melt, zap (polished by eye only). [a15, a16, a17]
- [ ] App icon on a real home screen (adaptive masks in `store/launch/preview-adaptive-masks.png`). [a03, b06]
- [ ] Splash on a real phone (a ground-strip flash may show at the bottom). [b06]
- [ ] Store screenshots in `store/shots/` after running `store/make_screens.py` (piano "BWANG!" clip at 360 wide was reported). [a06]
- [ ] Small phones: ask slider "Ask!" button clipped by 12 px at 320x568, duel panel covers own card. [b01]
- [ ] Large system font: logo and mode labels break at 150%. [a11]
