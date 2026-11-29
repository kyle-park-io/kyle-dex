#!/usr/bin/env bash
# Gives the user tokenA and tokenB and adds 2000 tokenA and 1000 tokenB of
# liquidity on the local backend (src/constants/constants.ts api_url outside
# production). Requests and settings: scripts/submit.sh.
DEX_API_URL="${DEX_API_URL:-http://localhost:3003/api}"
source "$(dirname "$0")/../submit.sh"
give_and_add tokenA tokenB 2000 1000
