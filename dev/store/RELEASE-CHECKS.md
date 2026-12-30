# Release checks: play it on a real phone

Checked against branch `release-web` on December 25, 2026. This game has never been tested on a real phone. This page is that test. Allow about an hour.

## Only you can answer these

1. **Did an ad appear in build 21?** The code allows builds with ads and builds without, and the public build page does not say which one 21 is. Step 19 tells you.
2. **How many Google testers are opted in today?** The last written count is 4 people on the list (Nov 17). Look in Play Console, Test and release, Testing, Closed testing.
3. **What did Google say about release 3?** It was sent for review on Nov 16. Look in Play Console, Publishing overview.
4. **Which phones can you borrow?** Steps 30 to 35 need a second phone. Step 41 needs an Android phone.
5. Settled on December 29, 2026: no ad in the first four rated duels, then at most every second one, three minutes apart, eight a day, before the result opens. Builds up to 21 still show one after every match.
6. **Do you want a "block player" button before you submit?** There is none. Both stores ask for one. See `review-notes.md`, risk 1.

Listing questions are at the top of `listing.md`. Review questions are at the top of `review-notes.md`.

## Which build is which

- **iPhone build 21** (version 1.0.21, Nov 19). In TestFlight. It plays the same as `release-web`; only the version code sent with play statistics changed since. iPhone only, no iPad version.
- **It stops working around February 17, 2027.** TestFlight builds last 90 days. [Apple: TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- **Android build 7** (version 1.0.7, Nov 30). Same game as `release-web`. It was built but not put on the test track by the build itself. Your testers may still have build 3, which is an older game without languages.
- **The website** still runs the old Nov 15 game until you approve the update.

Unless a step says otherwise, do it on **build 21**.

## Before you start

- Sound on, silent switch off, volume up.
- **If a real ad appears, never tap it.** Only tap its close button. Google counts taps on your own live ads as invalid. [Google: invalid traffic](https://support.google.com/admob/answer/3342054)
- A test ad says "Test mode" at the top. That one is safe to tap. [Google: test ads](https://developers.google.com/admob/ios/test-ads)
- Write PASS or FAIL next to each number. For a FAIL, take a screenshot.

## First run and sound

1. Install and open the app. Expect: a sky-blue splash, then the home screen with clouds, a kite and beans. No white flash.
   - **1b. Builds from `team/hl-next3` on, new install only.** Expect: a sheet over the home screen says that others can see your name, with links to Terms and Privacy Policy and one button, **I agree**. Open both links: each page opens inside the game, and the X brings you back to the question. On Android, Back closes the app from the question. Tap **I agree**, close the app and open it again. Expect: no question. Then install the build over an older one that you have played. Expect: no question.
2. Do not touch anything for 5 seconds. Expect: silence. Sound starts at your first tap.
3. Tap the speaker button twice (off, then on). Expect: the menu music plays.
4. Turn the speaker off and tap around. Expect: no sound at all. Turn it on. Expect: sound returns with no loud burst.
5. Stay on the home screen for 3 minutes. Expect: the music loops with no click or gap.

## A rated duel

6. Look at the home screen. Expect: three ranges, 1 to 100, 1 to 10,000 and 1 to 100,000. Pick 1 to 100 and tap **Play**.
7. Expect: "Finding a match", then a game within about 12 seconds. The menu music stops. If nobody else is waiting, a computer player takes the seat. Its name carries the mark BOT in the list and on its card.
8. Pick your number with the slider. Expect: the number follows your thumb with light ticks. The phone keyboard never opens. The minus, plus and RANDOM buttons work too.
9. Tap **Lock it in**. Expect: a lock sound and a small buzz. When both players are ready, a wheel spins to pick who goes first.
10. On your turn tap **HIGHER** or **LOWER**, move the slider, tap **Ask**. Expect: a Yes or Nope bubble, and the bar shows fewer numbers left.
11. Tap the small number-pad button next to **Back**. Expect: you can type the number. Tap it again for the slider.
12. On your next turn, do nothing for 40 seconds. Expect: the alarm clock counts down, there is a hurry sound near the end, then the game asks a question for you.
13. Keep asking until 10 numbers or fewer are left. Expect: "Which one is it?" with a button for each number. A wrong guess crosses that number out and the game goes on. Nobody loses a heart; there are no hearts.
14. Play until someone guesses right. Expect: a full cartoon knockout with sound and one strong buzz when it hits. No text is cut off at the edges.
15. Expect next: the result screen with your rating change, for example +20 or −20, and your new rating. A win also gives +5 coins. A loss gives none.
16. Tap **Play again**. Expect: it looks for a new match with the same range.
17. Play one duel on 1 to 10,000 and one on 1 to 100,000. Expect: big numbers fit on every screen.
18. After a win, tap **Powers** on your turn. Expect: five powers with prices. With 5 coins you can use Peek (2), Double Down (3) or Shield (3). Freeze (4) needs three or more players. Instant Showdown costs 8.

## Ads

19. Finish a match and wait on the result screen. Expect one of these:
    - **An ad opens once, just after the result screen.** Build 21 has ads. Close it with its own button. You should be back on the same result, and the sound should return. Then do steps 20 to 22.
    - **No ad.** Finish two more matches. If there is still no ad, build 21 has no ads, or no ad was ready. Skip steps 20 to 22; they need a new build with ads on.
20. Finish the next match. Expect: one chance for an ad at each finished match, from the first match on. Never during a match.
21. Leave a match early, then start another. Expect: no ad for the match you left.
22. Watch the ad itself. Expect: it is clearly an ad and has a close button that is easy to see and hit. Apple requires both. [Apple guideline 2.5.18](https://developer.apple.com/app-store/review/guidelines/#2.5.18)

A new test build should be made with "demo ads" ticked. Then every ad is a test ad.

## About and languages

23. On the home screen tap **i**. Expect: "If nobody is free, you play a bot. If someone leaves, a bot finishes their game.", sound credits, a language menu, links to Privacy, Terms and Support, and **Close**. There is nothing to buy anywhere in the game. A "Privacy choices" button appears only in builds with ads, and only where Google requires it.
24. Open Privacy, Terms and Support. Expect: each page opens, and "Back to the game" brings you back.
25. Change the language to العربية (Arabic). Expect: the whole game turns right to left. Play one turn. Then try one more language, and set it back to Automatic.

## Leaving, pausing, no internet

26. Start a duel and tap **Leave** while picking your number. Expect: you go straight home and your rating does not change.
27. In a duel, after the first question, tap **Leave**. Expect: "Leave the duel?" and how much rating you will lose. **Keep playing** returns to the game. **Leave** takes exactly that amount.
28. In a duel, swipe the app away completely, then open it again. Expect: home screen, and the rating loss is counted.
29. In a duel against a computer player, go to the phone's home screen for 30 seconds and come back. Then lock the phone for 10 seconds and unlock. Expect: the game is still there, and the sound returns once, not doubled. Also check that the screen does not dim or lock by itself during a 3-minute game.

## Friends room (needs a second phone)

Best with build 21 on both phones. If phone B uses the website, note that; it runs the older game for now.

30. Phone A: type a name and tap **Play with friends**. Expect: a room opens at once with a four-letter code, a QR code and **Send invite**.
31. Phone B: type a name, tap **Play with friends**, then type phone A's code in the CODE box and tap **Join**. Expect: both names show on both phones.
32. Phone B: leave, then scan the QR code with the camera. Expect: the **website** opens, not the app. The app does not catch invite links yet. If B has no name saved there, it says "Type your name first".
33. Phone A: add a bot, pick a range, set the turn timer to 20 sec, start. Play to the end. Expect: the bot is marked BOT, everyone sees each knockout, and the rating does not change on either phone.
34. Play a room with two phones. Tap the flag at the top, then Block. Expect: the other player's name becomes "Bean" on your phone only. Tap Unblock: the name is back. Tap Report by email. Expect: your mail app opens with the name, the room code and the time filled in. The same flag is on the result screen.
35. Both phones: pick the same range and tap **Play** at the same moment. Expect: you meet in a rated duel. Phone B leaves mid-game. Expect: phone A gets the win. You see the result screen, or the home screen with your rating gone up.

## Layout and settings

36. Look at the home screen, the asking screen and the result screen. Expect: nothing sits under the notch, the Dynamic Island or the bar at the bottom.
37. Turn the phone sideways. Expect: the game stays upright.
38. Set the phone's text size to the largest. Expect: Play, Lock it in and Ask can still be reached. Note anything cut off.
39. Turn on VoiceOver for 2 minutes. Expect: buttons are read by name, sliders can be moved, and "Your turn" is spoken.
40. On the home screen turn on airplane mode. Expect: a "No internet" card with **Try again** instead of the Play buttons. Turn it off. Expect: the home screen returns.

## Android

41. **Needs Android build 7 or later.** Check in Play Console which build your testers get first. Repeat steps 1 to 29 and 36 to 40, using TalkBack in step 39. Then press the system Back button in these places:
    - during a duel: the "Leave the duel?" question opens
    - on an open sheet: the sheet closes
    - during a knockout or the wheel: nothing happens
    - on the home screen: the app closes

## Before a store build (for whoever makes it)

42. Run `bash dev/run_quick.sh`. Expect: every line says PASS.
43. Build with "ads" ticked for a live build, or "demo ads" for testing. Never both. The build stops by itself if the AdMob ids are missing or wrong. Nobody edits ids by hand.
44. Build with Xcode 26 or later. The iPhone workflow uses a macOS 26 machine. [Apple: upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)
