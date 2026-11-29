# Sourced by scripts/dev/*.sh and scripts/prod/*.sh: sends transactions
# through the backend's common/submit with the request the swap and staking
# screens send (src/api/common/dto/common.request.ts SubmitContractDto):
#   { network, userAddress, contractAddress, function, args }
# Account, token and Router addresses are looked up by name from the API
# (client/getClientList, token/getTokenContractList, utils/getRouter), so the
# same script works on any deployment. Router calls end with a deadline 20
# minutes ahead, as the screens send it (frontend src/dex/services/deadline.ts).
#
# Settings (environment):
#   DEX_API_URL   the API base, set by the dev/ or prod/ script
#   DEX_NETWORK   hardhat (default); client/getClientList answers only hardhat
#   DEX_ADMIN     the account that hands out tokens (default admin)
#   DEX_USER      the account that adds liquidity and swaps (default user1)
#   DEX_SLEEP     seconds between calls (default 2)
# script/server's example accounts are example-alice, example-bob and
# example-carol, so against it:
#   DEX_API_URL=http://127.0.0.1:4345/api DEX_ADMIN=example-alice \
#     DEX_USER=example-bob scripts/dev/dex.sh
set -euo pipefail
# a failure inside $(...) stops the script too
shopt -s inherit_errexit

: "${DEX_API_URL:?set DEX_API_URL, or run a script in scripts/dev or scripts/prod}"
DEX_NETWORK="${DEX_NETWORK:-hardhat}"
DEX_ADMIN="${DEX_ADMIN:-admin}"
DEX_USER="${DEX_USER:-user1}"
DEX_SLEEP="${DEX_SLEEP:-2}"

for tool in curl node; do
  if ! command -v "$tool" >/dev/null; then
    echo "$tool is not on PATH" >&2
    exit 1
  fi
done

# api_get <route>: the body of a GET, or a message and exit 1.
api_get() {
  local out
  if ! out=$(curl -sS --fail-with-body --max-time 30 "$DEX_API_URL/$1"); then
    echo "GET $DEX_API_URL/$1 failed${out:+: $out}. Check that the backend runs at $DEX_API_URL, or set DEX_API_URL." >&2
    exit 1
  fi
  printf '%s' "$out"
}

# address_in <route> <name> <what>: the address of the entry with that name
# in the list the route answers.
address_in() {
  local list
  list=$(api_get "$1") || exit 1
  node -e '
    const [route, list, name, what] = process.argv.slice(1);
    const hit = JSON.parse(list).find((e) => e.name === name);
    if (hit === undefined) {
      const names = JSON.parse(list).map((e) => e.name).join(", ");
      console.error(`no ${what} "${name}" in ${route} (${names})`);
      process.exit(1);
    }
    console.log(hit.address);
  ' "$1" "$list" "$2" "$3"
}

# client_address <name>: an account the backend holds a key for. Set
# DEX_ADMIN and DEX_USER to names that client/getClientList lists.
client_address() {
  address_in "client/getClientList?network=$DEX_NETWORK" "$1" account
}

token_address() {
  address_in "token/getTokenContractList?network=$DEX_NETWORK" "$1" token
}

router_address() {
  api_get "utils/getRouter?network=$DEX_NETWORK"
}

# The Unix time 20 minutes from now, as a decimal string.
deadline() {
  echo $(($(date +%s) + 20 * 60))
}

# submit <from address> <contract address> <function> <args JSON>: prints
# "<function> <HTTP status> <response>" and exits 1 unless the status is 2xx.
submit() {
  local body out status
  body=$(node -e '
    const [network, userAddress, contractAddress, fn, args] = process.argv.slice(1);
    console.log(JSON.stringify({
      network, userAddress, contractAddress, function: fn, args: JSON.parse(args),
    }));
  ' "$DEX_NETWORK" "$1" "$2" "$3" "$4")
  out=$(curl -sS --max-time 60 -w '\n%{http_code}' -X POST \
    "$DEX_API_URL/common/submit" \
    -H 'accept: application/json' \
    -H 'Content-Type: application/json' \
    -d "$body")
  status=${out##*$'\n'}
  echo "$3 $status ${out%$'\n'*}"
  if [[ $status != 2* ]]; then
    echo "$3 failed with HTTP $status. Request: $body" >&2
    exit 1
  fi
  sleep "$DEX_SLEEP"
}

# give_and_add <tokenA> <tokenB> <amountA> <amountB>: the admin sends the
# user 5000000 of each token, the user approves the Router for both and adds
# amountA and amountB as liquidity.
give_and_add() {
  local admin user router a b
  admin=$(client_address "$DEX_ADMIN")
  user=$(client_address "$DEX_USER")
  router=$(router_address)
  a=$(token_address "$1")
  b=$(token_address "$2")
  submit "$admin" "$a" transfer "[\"$user\", \"5000000\"]"
  submit "$admin" "$b" transfer "[\"$user\", \"5000000\"]"
  submit "$user" "$a" approve "[\"$router\", \"100000000\"]"
  submit "$user" "$b" approve "[\"$router\", \"100000000\"]"
  submit "$user" "$router" addLiquidity \
    "[\"$a\", \"$b\", \"$3\", \"$4\", \"0\", \"0\", \"$user\", \"$(deadline)\"]"
}

# swap_path <amount> <token>...: the user swaps amount of the first token
# along the path.
swap_path() {
  local user router amount path=""
  user=$(client_address "$DEX_USER")
  router=$(router_address)
  amount=$1
  shift
  for name in "$@"; do
    path+="${path:+, }\"$(token_address "$name")\""
  done
  submit "$user" "$router" swapExactTokensForTokens \
    "[\"$amount\", \"0\", [$path], \"$user\", \"$(deadline)\"]"
}
