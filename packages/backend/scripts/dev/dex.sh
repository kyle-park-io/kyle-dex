#!/usr/bin/env bash
# Runs addAB.sh, addBC.sh and swapAC.sh in order, stopping at the first
# failure. Settings: scripts/submit.sh.
set -euo pipefail
here=$(dirname "$0")
"$here/addAB.sh"
"$here/addBC.sh"
"$here/swapAC.sh"
