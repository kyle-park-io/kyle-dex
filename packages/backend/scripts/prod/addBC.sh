#!/usr/bin/env bash
# Gives the user tokenB and tokenC and adds 1000 tokenB and 2000 tokenC of
# liquidity on the deployed backend (src/constants/constants.ts prod_api_url).
# Requests and settings: scripts/submit.sh.
DEX_API_URL="${DEX_API_URL:-https://jungho.dev/api-dex/api}"
source "$(dirname "$0")/../submit.sh"
give_and_add tokenB tokenC 1000 2000
