#!/bin/sh
# Makes a practice-call WAV from its script with the Mac's own voice (never a
# person's): mono, 48 kHz, 16-bit, which is what Chrome's fake microphone
# plays. Run it from anywhere after editing a script; every name in a script
# must be on its made-up roster (README.md).
#
#   ./e2e/fixtures/make-practice-call.sh                  # practice-call.txt (football)
#   RATE=200 ./e2e/fixtures/make-practice-call.sh basketball-call
#
# RATE is words a minute (say's default when unset). The basketball call is
# made at 200, about a real announcer's pace, which keeps it near 3 minutes.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:-practice-call}"
voice="${VOICE:-Samantha}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
if [ -n "${RATE:-}" ]; then
  say -v "$voice" -r "$RATE" -f "$here/$name.txt" -o "$tmp/call.aiff"
else
  say -v "$voice" -f "$here/$name.txt" -o "$tmp/call.aiff"
fi
afconvert -f WAVE -d LEI16@48000 -c 1 "$tmp/call.aiff" "$here/$name.wav"
afinfo "$here/$name.wav" | grep -E "Data format|estimated duration"
