#!/bin/bash
# Quick check for workers. Needs `npm ci --prefix dev/test` once. Works from any folder.
# Exits non-zero if any check fails, crashes, times out or gives no result. The lead runs the full run_tests.sh.
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
. ./check.sh || exit 1
build_all
cd test
check sfx 60 '^PASS sfx' node sfx_check.js
check "solo game" 900 '^errors \[\]' node sim.js
check "quick play" 120 '^PASS quick play' node quick.js
check "two-phone turns" 100 '^PASS timer' node timer.js
check "leave flow" 180 '^# pass [1-9]' node --test --test-reporter=tap leave-flow.test.cjs
check "rated duels" 900 '^PASS resume' node resume.js rated
check "finished-game ads" 400 '^# pass [1-9]' node --test --test-reporter=tap finished-game-ads.test.cjs
check "no endless waiting, block and report" 360 '^# pass [1-9]' node --test --test-reporter=tap waiting.test.cjs
check "inside a frame" 700 '^# pass [1-9]' node --test --test-reporter=tap frame.test.cjs  # needs Chrome or Chromium
check "first duel" 600 '^# pass [1-9]' node --test --test-reporter=tap first-duel.test.cjs
check "rated rules" 400 '^# pass [1-9]' node --test --test-reporter=tap rated-rules.test.cjs
check "the rival's question" 120 '^# pass [1-9]' node --test --test-reporter=tap question.test.cjs
check "iPhone" 180 '^# pass [1-9]' node --test --test-reporter=tap iphone.test.cjs
check names 180 '^PASS names' node names.js
check bots 60 '^PASS bots' node bots_check.js
check "invite link" 180 '^# pass [1-9]' node --test --test-reporter=tap invite.test.cjs
check "winter knockouts" 180 '^# pass [1-9]' node --test --test-reporter=tap winter.test.cjs
check "app: terms" 180 '^# pass [1-9]' node --test --test-reporter=tap ../app/test/terms.test.cjs
check haptics 60 '^PASS haptics' node haptics.js
exit $BAD
