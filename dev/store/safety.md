# Block and report

Checked December 25, 2026 against the official pages, and updated December 29 for the Android release:
[Apple 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content),
[Google's policy](https://support.google.com/googleplay/android-developer/answer/9876937) and
[Google's explanation](https://support.google.com/googleplay/android-developer/answer/12923286).

## What strangers can show each other
- A name of up to 12 letters. This is the only thing a player can write.
- A bean and hat, a rating, and six fixed faces with a babble sound.
- No messages, no pictures, no voice, no links.

So both store rules apply, but only because of the name. The rules about chat, pictures and creators do not.

## What the stores ask, and what the game does now

| They ask for | The game now | Enough? |
|---|---|---|
| A filter (Apple) | Bad names become "Bean" in Play. Friends rooms use a shorter list. | Yes |
| Block a player (both) | Flag, then Block. The name shows as "Bean", faces and sounds stop, and Play never puts the two together again on this device. In a friends room you host, they get no seat. | Yes for you. It does not remove anyone from the game for everybody. |
| Report inside the app (both) | Flag, then Report: one tap stores the shown name in the statistics table (`report`). Report by email is there too, for longer stories. The public iPhone app sends no statistics, so it only has the email. | Yes |
| Quick answers and action (both) | Only if somebody looks at the reports in Supabase and at the support mailbox. | Depends on the owner |
| Contact address (Apple) | On the sheet itself and on the Support page. | Yes |
| Agree to the terms before writing anything (Google) | In the store builds (`team/hl-next3`): the first time the app opens, one sentence with links to Terms and Privacy and the button "I agree", before the name box can be used. Asked once, of everyone. The website has no such step. | Yes |

Until now the flag only hid the name and added one to an anonymous count, while some languages said "Report sent". Nothing reached anyone. That is gone.

## What it cannot do
- A block follows the random ID on the other device. Clearing the app or reinstalling gives a new one.
- In a room hosted by a third person, a blocked player keeps their seat, but shows as "Bean" and silent.
- A duel already going is played to the end.
- A person you blocked may see your name for up to three seconds while the game looks for a match. They cannot play you.
- Empty seats in Play are filled by computer players who look like people, so some reports will name a computer.
- A report is the player's word. Nothing in the mail proves it.

## What a small change on the server would add
1. A table for reports: shown name, room code, time, and the random IDs of both players. One tap, no mail app.
2. A list of banned IDs that the game reads before Play. That is the only way to remove somebody for everyone.

The owner would have to agree to:
- run one database script in Supabase, and keep the list;
- look at reports about once a day, and decide who is banned;
- say in the privacy page and in both store forms that reports and IDs are stored, and for how long;
- answer people who think a ban is wrong.

## Before the next store build
- See the terms step once on a real iPhone and once on a real Android phone: `RELEASE-CHECKS.md`, step 1b. This was only checked in a browser.
- Check that support@liquidhorizongame.com receives mail, and that someone reads it.
- Tap Report by email once on a real iPhone and once on a real Android phone. This was only checked in a browser.
- Update the date on the privacy page. One line there and one in the terms were changed.
