#!/usr/bin/env bash
# Swaps 100 tokenA for tokenC through tokenB on the local backend
# (src/constants/constants.ts api_url outside production). Requests and
# settings: scripts/submit.sh.
DEX_API_URL="${DEX_API_URL:-http://localhost:3003/api}"
source "$(dirname "$0")/../submit.sh"
swap_path 100 tokenA tokenB tokenC
