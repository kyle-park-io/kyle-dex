import axios from 'axios';

// What the swap and staking screens say when their first read fails. A 404
// keeps the server's own reason (for example "token contract list not found"
// on a network with no contracts); other failures used to leave the screen
// empty with a spinner, so they get a reason and what to do next here.
export function loadFailureMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status === 404) {
      return String(
        err.response?.data?.message ?? 'Not found on this network.',
      );
    }
    if (status === undefined) {
      return 'The DEX server did not answer. Reload the page to try again.';
    }
  }
  return 'The server could not read this network. Choose another network in the header, or reload the page to try again.';
}
