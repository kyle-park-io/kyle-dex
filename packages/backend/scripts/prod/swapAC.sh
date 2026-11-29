#!/usr/bin/env bash
# Swaps 100 tokenA for tokenC through tokenB on the deployed backend
# (src/constants/constants.ts prod_api_url). Requests and settings:
# scripts/submit.sh.
DEX_API_URL="${DEX_API_URL:-https://jungho.dev/api-dex/api}"
source "$(dirname "$0")/../submit.sh"
swap_path 100 tokenA tokenB tokenC
