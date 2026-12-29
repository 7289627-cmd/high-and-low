# High & Low

A phone party game. Everyone hides a number, then takes turns asking "is it higher or lower than…?" Get someone down to 10 numbers and you have to guess it exactly. Guess right and their bean meets a very silly end.

**Play:** https://7289627-cmd.github.io/high-and-low/

On iPhone, open the link in Safari, tap Share, then Add to Home Screen.

## Dev
- Game source lives in `dev/src`. `dev/build.py web` builds `index.html`.
- `bash dev/run_quick.sh` is the quick check: it builds, plays simulated games, prints PASS or FAIL for each check and exits non-zero if anything fails. Run `npm ci --prefix dev/test` once first.
- Rules for contributors and AI workers: `dev/WORKER_GUIDE.md`.
- Multiplayer uses Supabase Realtime broadcast. The key in `dev/config.json` is a publishable key, meant to be public.
