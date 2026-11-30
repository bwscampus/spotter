#!/bin/sh
# Makes practice-call.wav from practice-call.txt with the Mac's own voice
# (never a person's): mono, 48 kHz, 16-bit, which is what Chrome's fake
# microphone plays. Run it from anywhere after editing the script; every name
# in the script must be on the made-up roster in e2e/practice-roster.ts.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
voice="${VOICE:-Samantha}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
say -v "$voice" -f "$here/practice-call.txt" -o "$tmp/call.aiff"
afconvert -f WAVE -d LEI16@48000 -c 1 "$tmp/call.aiff" "$here/practice-call.wav"
afinfo "$here/practice-call.wav" | grep -E "Data format|estimated duration"
