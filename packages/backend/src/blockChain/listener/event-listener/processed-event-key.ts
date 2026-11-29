// The cache key that marks one log as processed, so a log the listener
// delivers again is not counted twice. A log is one (transaction, log index)
// pair: one transaction can emit the same event from the same contract more
// than once (a Pair's first mint sends LP tokens to the zero address and to
// the provider, a burn moves them to the pair and then burns them), so the
// event's name cannot stand in for the index.
export function processedEventKey(
  network: string,
  contractAddress: string,
  txHash: string,
  logIndex: number,
): string {
  return `network.${network}.${contractAddress}.${txHash}.log.${logIndex}`;
}

// The value of a processed-event key while processEvent runs. handleEvent
// sets it before processing, so a copy of the log delivered during the
// processing is skipped. processEvent replaces it with the block time when
// it finishes and deletes it when it fails, so a later copy is processed.
export const EVENT_IN_PROGRESS = 'in progress';
