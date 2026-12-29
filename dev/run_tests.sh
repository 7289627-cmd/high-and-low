#!/bin/bash
# Full check. Prints PASS/FAIL lines and exits non-zero if any check fails, crashes, times out or gives no result. Works from any folder.
# Needs once: `npm ci --prefix dev/test`, `npm ci --prefix dev/app`, ffmpeg, and Playwright for Python.
# HL_TEST_PYTHON picks the Python that has Playwright. HL_JOBS sets how many checks run side by side (6). The slowest start first.
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
. ./check.sh || exit 1
build_all
cd test
tap(){ par "$1" 180 '^# pass [1-9]' node --test --test-reporter=tap "$2"; }
check match 400 '^PASS match' node match.js  # on its own: it measures how fast a game starts
for s in 11 29 47; do par "chaos $s" 800 '^PASS chaos' node chaos.js $s; done
for n in 1 2 3; do par "resume $n/3" 700 '^PASS resume' node resume.js $n/3; done
par "solo game" 900 '^errors \[\]' node sim.js
par "two-phone game" 800 '^END' node mp.js
par "web two-phone game" 800 '^END' node mp_web.js
par leave 900 '^PASS leave' node leave.js
par duel 700 '^PASS duel' node duel.js
par powers 500 '^PASS powers' node powers.js
par "private knowledge" 600 '^PASS private knowledge' node private.js
par track 600 '^PASS track' node track.js
par security 150 '^PASS security' node xss_check.js
par "timer auto-ask" 100 '^PASS timer' node timer.js
par "quick play" 300 '^PASS quick play' node quick.js
par streak 120 '^PASS streak' node streak.js
par share 100 '^PASS share' node share.js
tap "leave flow" leave-flow.test.cjs
tap "finished-game ads" finished-game-ads.test.cjs
par "first duel" 600 '^# pass [1-9]' node --test --test-reporter=tap first-duel.test.cjs
par "rated rules" 400 '^# pass [1-9]' node --test --test-reporter=tap rated-rules.test.cjs
par "the rival's question" 180 '^# pass [1-9]' node --test --test-reporter=tap question.test.cjs
par "no endless waiting, block and report" 420 '^# pass [1-9]' node --test --test-reporter=tap waiting.test.cjs
tap "iPhone" iphone.test.cjs
tap "invite link" invite.test.cjs
tap "winter knockouts" winter.test.cjs
tap translations i18n.test.cjs
tap "audio recovery" audio-recovery.test.cjs
A=../app/test
tap "app: ads only" $A/ads-only.test.cjs
tap "app: audio" $A/audio-lifecycle.test.cjs
tap "app: ad preload" $A/interstitial-preload.test.cjs
tap "app: support page" $A/localized-support.test.cjs
tap "app: consent" $A/privacy-options.test.cjs
tap "app: terms" $A/terms.test.cjs
tap "app: age signal and sharing" $A/age-share.test.cjs
par "app: ads build" 120 '^OK' "$PY" $A/ads-build-config.test.py
par "app: iPhone privacy file" 120 '^OK' "$PY" $A/ios-privacy-manifest.test.py
par sfx 60 '^PASS sfx' node sfx_check.js
par bots 60 '^PASS bots' node bots_check.js
par names 180 '^PASS names' node names.js
par haptics 60 '^PASS haptics' node haptics.js
par hlnative 120 '^PASS hlnative' node hlnative.js
settle  # these use the whole processor, which would upset the timed games above
par "sound levels" 300 '^PASS sound levels' node sound_levels.js
par "inside a frame" 600 '^# pass [1-9]' node --test --test-reporter=tap frame.test.cjs  # needs Chrome or Chromium
HL_BUDGET=550 par "real browser" 600 '^PASS real browser' "$PY" real_browser.py
par look 300 '^PASS look' "$PY" shot_look.py
finish
