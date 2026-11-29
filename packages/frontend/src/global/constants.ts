import { createStore } from 'solid-js/store';

const isProd = process.env.NODE_ENV === 'production';

// script/setup builds the example frontend with these set, so it talks to the
// example backend on the same origin. Unset, each value is what it was.
const env = import.meta.env;

const [globalState] = createStore({
  ingress_reverse_proxy_url:
    env.VITE_DEX_INGRESS_URL ??
    (isProd ? 'https://jungho.dev' : 'http://localhost:8080'),
  url:
    env.VITE_DEX_URL ??
    (isProd ? 'https://jungho.dev' : 'http://localhost:3004'),
  api_url: env.VITE_DEX_API_URL ?? 'https://jungho.dev/api-dex/api',
  isProd,
  isOpen: true,
  hardhat_admin_address:
    env.VITE_DEX_ADMIN_ADDRESS ?? '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  hardhat_weth_address:
    env.VITE_DEX_WETH_ADDRESS ?? '0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9',
});

export { globalState };
