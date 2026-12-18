# kyle-dex

A test DEX on the Uniswap V2 contracts of kyle-project-contracts: a NestJS
backend that follows the chain through event listeners and answers the API,
and a SolidJS frontend with chart, staking, swap and account screens.

## Run with example data

`script/server` starts the DEX at <http://127.0.0.1:4345/dex> with example
data and no outside connection: no chain RPC, no wallet, no visitor counter,
and no `config-prod/` or `artifacts/` from other repositories.
`script/server --empty` starts it with the contracts deployed and nothing
traded yet. Set `DEX_EXAMPLES_PORT` to use another port.

`script/server` runs `script/setup` first, which installs the dependencies,
builds both packages and writes a new `.work/examples/` (git-ignored). The
backend then feeds the example history through its event listener at every
start, so times are counted back from the start and nothing is kept between
runs. Example addresses are made up (`0x000...01` is `example-alice`).

| Network in the header | What the example shows                                                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hardhat               | 10 pairs (one busy pair with more than 50 events, one with liquidity removed, WETH pairs, one created 2 hours ago with no liquidity), accounts `example-alice`, `example-bob` and `example-carol` (never traded) |
| Sepolia               | A reachable network with no contracts deployed                                                                                                                                                                   |
| Amoy                  | A network whose RPC endpoint is down                                                                                                                                                                             |

What the example cannot show:

- Swap and staking submissions are checked against the example chain and
  answer with an example receipt. Nothing is signed or sent, and the chart
  does not change.
- Sepolia and Amoy accounts come from MetaMask, so the account and balance
  screens of those networks need a real wallet.

`cd packages/backend && yarn test:jest src/examples` checks that the example
data produces every state the screens tell apart.

## Layout

Every folder and top-level script, counted from the repository root.

| Path                                                                                          | Description                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`.husky/`](.husky/)                                                                          | Git hooks: commitlint on the message, `npm test` before a commit, `prettier-format` before a push. Inactive until `yarn run husky-postinstall`                                                                                                                  |
| [`packages/`](packages/)                                                                      | The lerna packages                                                                                                                                                                                                                                              |
| &nbsp;&nbsp;&nbsp;&nbsp;[`backend/`](packages/backend/)                                       | NestJS API, chain event listeners and deployment scripts. Deploying is in its README                                                                                                                                                                            |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`__tests__/`](packages/backend/__tests__/)   | The lerna placeholder test (`yarn test`)                                                                                                                                                                                                                        |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`config/`](packages/backend/config/)         | `common.yaml`, `dev.yaml`, `prod.yaml`, merged with `config-prod/prod.yaml` at start                                                                                                                                                                            |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`lib/`](packages/backend/lib/)               | The lerna placeholder module                                                                                                                                                                                                                                    |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`production/`](packages/backend/production/) | `package.json` and `tsconfig.json` for the production image                                                                                                                                                                                                     |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`scripts/`](packages/backend/scripts/)       | Shell scripts that call the API to hand out tokens, add liquidity and swap, for `dev/` (localhost:3003) and `prod/`. `submit.sh` holds the requests they send and the account names they use; `start-server.sh` starts the built backend                        |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`src/`](packages/backend/src/)               | The backend source. `examples/` holds the example chain, wallet and history that `script/server` uses                                                                                                                                                           |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`test/`](packages/backend/test/)             | The e2e test (`yarn test:e2e`)                                                                                                                                                                                                                                  |
| &nbsp;&nbsp;&nbsp;&nbsp;[`frontend/`](packages/frontend/)                                     | SolidJS screens, served under `/dex`                                                                                                                                                                                                                            |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`__tests__/`](packages/frontend/__tests__/)  | The lerna placeholder test                                                                                                                                                                                                                                      |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`lib/`](packages/frontend/lib/)              | The lerna placeholder module                                                                                                                                                                                                                                    |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`public/`](packages/frontend/public/)        | Background images and icons                                                                                                                                                                                                                                     |
| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[`src/`](packages/frontend/src/)              | The screens, one folder per screen (`dex/` with the chart, swap and staking screens, `account/`, `about/`) and shared `layout/` and `global/`. `chart/` holds only the chart screen's CSS                                                                       |
| [`script/`](script/)                                                                          | `setup` and `server`: run the DEX with example data (see above)                                                                                                                                                                                                 |
| [`scripts/`](scripts/)                                                                        | `build.sh` builds the frontend into `packages/backend/build/`, `push.sh` runs the backend's `push2gke_artifact.sh`, `integration.sh` runs both. `unreached-files.mjs` lists source files that no import reaches from the entry points (a frontend test runs it) |
| [`dev.sh`](dev.sh)                                                                            | Runs `scripts/build.sh` and `scripts/push.sh`, then [`run-server.sh`](https://github.com/kyle-park-io/kubernetes/blob/main/kubernetes/dex/dex-app-k8s/run-server.sh) of the `kubernetes` repository, cloned next to this one, which redeploys `dex-app-server`                                                                                                                                                      |
| [`init.sh`](init.sh)                                                                          | Installs and upgrades the dependencies and the git hooks                                                                                                                                                                                                        |
| [`git.sh`](git.sh)                                                                            | Sets the local git author of this checkout                                                                                                                                                                                                                      |
| [`lerna.json`](lerna.json)                                                                    | Lerna settings (version, yarn, conventional commits)                                                                                                                                                                                                            |
| [`.commitlintrc`](.commitlintrc)                                                              | Commit message rule: Conventional Commits                                                                                                                                                                                                                       |
| [`.eslintignore`](.eslintignore)                                                              | Build folders ESLint skips                                                                                                                                                                                                                                      |

## License

This repository is public for reading. All rights reserved by Kyle Park.
