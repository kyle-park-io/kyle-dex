#!/usr/bin/env bash
# Gives the user tokenA and tokenB and adds 2000 tokenA and 1000 tokenB of
# liquidity on the deployed backend (src/constants/constants.ts prod_api_url).
# Requests and settings: scripts/submit.sh.
DEX_API_URL="${DEX_API_URL:-https://jungho.dev/api-dex/api}"
source "$(dirname "$0")/../submit.sh"
give_and_add tokenA tokenB 2000 1000
