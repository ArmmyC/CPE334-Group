#!/usr/bin/env bash
# NFR-14 (SR-08): 50 sequential requests each to the catalog and the borrower request list,
# then the 95th percentile of the response times. The target is at most 1 second.
# Usage: BASE_URL=https://... MEASURE_EMAIL=... MEASURE_PASSWORD=... infra/measure-response-time.sh [count]
# MEASURE_EMAIL and MEASURE_PASSWORD must be a Borrower account: both routes are Borrower only
# and a Custodian account gets 403. The script signs out again at the end.
# infra/measure-response-time.sh --p95-of reads numbers on stdin and prints their 95th percentile
# (used by the unit test TEST-SR08-01).
# It reads data only and sends no Origin header. The password never appears in an argument list
# or in the output. The result is printed as text and as one JSON line (the last line).
set -euo pipefail

# The 95th percentile (nearest rank) of the numbers on stdin: the value at rank ceil(0.95 * n).
percentile95() {
  sort -n | awk '{a[NR]=$1} END{if (NR==0) exit 1; r=int(0.95*NR); if (r<0.95*NR) r++; print a[r]}'
}
if [ "${1:-}" = "--p95-of" ]; then
  percentile95
  exit
fi

: "${BASE_URL:?BASE_URL is required}"
: "${MEASURE_EMAIL:?MEASURE_EMAIL is required}"
: "${MEASURE_PASSWORD:?MEASURE_PASSWORD is required}"
BASE_URL="${BASE_URL%/}"
COUNT="${1:-50}"
TARGET_SECONDS=1
jar="$(mktemp)"
# Sign out on exit so a run does not leave a session on the server until it expires.
signout() {
  curl -s -o /dev/null --max-time 20 -b "$jar" -X POST "$BASE_URL/api/auth/logout" || true
  rm -f "$jar"
}
trap signout EXIT

# The login body is built here (no jq needed) with quotes and backslashes escaped.
json_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }
body="$(printf '{"email":"%s","password":"%s"}' "$(json_escape "$MEASURE_EMAIL")" "$(json_escape "$MEASURE_PASSWORD")")"
code="$(printf '%s' "$body" | curl -s -o /dev/null -w '%{http_code}' --max-time 20 -c "$jar" -X POST \
  -H 'Content-Type: application/json' -d @- "$BASE_URL/api/auth/login")"
[ "$code" = "200" ] || { echo "Login failed with status $code" >&2; exit 1; }

# Prints the 95th percentile (nearest rank) of COUNT sequential requests to one path.
p95() {
  local path="$1" times status
  times="$(mktemp)"
  for _ in $(seq "$COUNT"); do
    status="$(curl -s -o /dev/null -w '%{http_code} %{time_total}\n' --max-time 20 -b "$jar" "$BASE_URL$path")"
    [ "${status%% *}" = "200" ] || { echo "GET $path returned ${status%% *}" >&2; rm -f "$times"; exit 1; }
    echo "${status##* }" >> "$times"
  done
  percentile95 < "$times"
  rm -f "$times"
}

catalog="$(p95 /api/equipment-types)"
requests="$(p95 /api/requests)"
verdict() { awk -v v="$1" -v t="$TARGET_SECONDS" 'BEGIN{print (v<=t) ? "PASS" : "FAIL"}'; }

echo "Target: p95 <= ${TARGET_SECONDS}s over $COUNT sequential requests ($BASE_URL)"
echo "GET /api/equipment-types p95 ${catalog}s $(verdict "$catalog")"
echo "GET /api/requests        p95 ${requests}s $(verdict "$requests")"
printf '{"baseUrl":"%s","count":%s,"targetSeconds":%s,"catalogP95":%s,"requestsP95":%s,"catalog":"%s","requests":"%s"}\n' \
  "$BASE_URL" "$COUNT" "$TARGET_SECONDS" "$catalog" "$requests" "$(verdict "$catalog")" "$(verdict "$requests")"
