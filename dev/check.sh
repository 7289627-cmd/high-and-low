# Shared by run_quick.sh and run_tests.sh. Source it from the dev folder: it finds Python and defines check, par, finish and build_all.
PY=${HL_TEST_PYTHON:-python3}
if ! "$PY" -c '' >/dev/null 2>&1; then  # Windows: python3 can be a Store placeholder
  PY=$(py -3 -c 'import sys;print(sys.executable)' 2>/dev/null | tr -d '\r')
  [ -n "$PY" ] || { echo "FAIL build: no working Python 3"; exit 1; }
fi
export HL_TEST_PYTHON="$PY"  # the .test.cjs files build their own copy
BAD=0
# check <name> <seconds allowed> <pattern the output must contain> <command...>
check(){
  local name=$1 secs=$2 want=$3 out rc why; shift 3
  out=$(timeout "$secs" "$@" 2>&1); rc=$?
  if [ $rc -eq 0 ] && grep -qE "$want" <<<"$out"; then echo "PASS $name"; return 0; fi
  [ $rc -eq 124 ] && why="FAIL $name: timeout after ${secs}s" || why="FAIL $name (exit $rc)"
  # name every failed test, even above the last lines. One print, so side-by-side checks do not mix
  printf '%s\n%s\n' "$why" "$(grep -E '^ *not ok' <<<"$out"; grep -vE '^ *$' <<<"$out" | tail -n 25)"; BAD=1; return 1
}
# par: the same as check, but side by side, HL_JOBS at a time. settle waits for them all, finish also exits.
PIDS=()
par(){ while [ "$(jobs -rp | wc -l)" -ge "${HL_JOBS:-6}" ]; do sleep 0.2; done; check "$@" & PIDS+=($!); }
settle(){ local p; for p in "${PIDS[@]}"; do wait "$p" || BAD=1; done; PIDS=(); }
finish(){ settle; exit $BAD; }
# later checks read the built files, so stop here if they are missing or broken
build_all(){
  check build 120 '^BUILD OK' "$PY" build.py && check "web build" 120 '^WEB BUILD OK' "$PY" build.py web || exit 1
  local f; for f in test/_built.js test/_built_web.js; do node --check $f || { echo "FAIL syntax $f"; exit 1; }; done; echo "PASS syntax"
}
