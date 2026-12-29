# What game websites would still ask for

Read on Dec 25, 2026 from the official pages listed at the end. Nothing was sent to any site and no site's kit is in the game.

## Ready now
- Plays inside a sandboxed frame at 390x700, 844x390, 907x510 and 1280x720: a duel, and a friends room between two frames. Also with storage blocked.
- The page around the game stays still. Back leaves in one press. Sound waits for a tap. No request goes to an ad network.
- Fonts, sounds and libraries are bundled. The whole game is about 3 MB (CrazyGames allows 50 MB at first load; Poki wants loading under 10 seconds).
- Checked by `dev/test/frame.test.cjs`, which is part of `dev/run_quick.sh`.

## CrazyGames
- Friends rooms: send the room and whether it can be joined through their kit, let a friend join straight away, and show the player's CrazyGames name.
- Invite: our link opens our own playable page, which they do not allow. Use their invite link in their copy.
- Small text: at least 11 px at 800x450. Our 14 px text shows at 11.2 px there. A few 10 to 13 px labels show smaller and need a pass.
- Language: use the language their kit reports. The game now follows the browser.
- Names other players can see need a word filter. The game has one; compare it with their list.
- A short privacy or terms notice for new players, because we send play statistics.
- Ads are off in their first stage (Basic Launch). Their kit is optional there, and needed for the full launch.

## Poki
- Their kit is required, with a signal when play starts and stops, and their ad breaks between games. No other ads.
- They block every outside address. Ask them to approve the Supabase address used for rooms and for play statistics. Without it nobody can play, because even a duel with a bot needs the connection.
- No outgoing links. The privacy page must open through their kit and be reachable inside the game.
- The picture must fill a wide 16:9 frame. The background does; the game itself is a column in the middle. They may ask for a wider layout.
- Compare the name filter with their word list. Supply a still and a moving thumbnail.

## Work on our side for either one
- A separate copy of the web build. The page's own security rule only loads scripts from the game's folder, so a site's kit would be blocked until that copy allows it.
- An account and an agreement with the site. That is the owner's decision.

## Sources
- https://docs.crazygames.com/requirements/technical/
- https://docs.crazygames.com/requirements/gameplay/
- https://docs.crazygames.com/requirements/multiplayer/
- https://developers.poki.com/guide/requirements-quality
- https://developers.poki.com/guide/external-resources-policy
