import { isValidPrivateScalar } from './bitcoinAddressCodec';
import {
  BATCH_AFFINE_SIZE,
  BatchAffineCursor,
  FastHash160Scratch,
  targetHash160ToWords,
} from './fastBatchEngine';

export interface ScanSubRangeOptions {
  startKey: bigint;
  endKey: bigint;
  targetHash160: Uint8Array;
  shouldStop: () => boolean;
  onBatchProcessed?: (deltaChecked: number) => void;
  reportBatchSize?: number;
}

/**
 * High-speed synchronous sub-range scanner using:
 * 1) Montgomery Batch Affine EC stepping (1 modular inverse per 256 keys).
 * 2) Zero-allocation single-block SHA-256 + RIPEMD-160 with 32-bit word comparison.
 */
export function scanSubRange({
  startKey,
  endKey,
  targetHash160,
  shouldStop,
  onBatchProcessed,
  reportBatchSize = BATCH_AFFINE_SIZE,
}: ScanSubRangeOptions): bigint | null {
  const targetWords = targetHash160ToWords(targetHash160);
  if (!isValidPrivateScalar(startKey)) {
    throw new Error('Start key out of range');
  }
  if (!isValidPrivateScalar(endKey)) {
    throw new Error('End key out of range');
  }
  if (startKey > endKey) {
    return null;
  }

  const t0 = targetWords[0];
  const t1 = targetWords[1];
  const t2 = targetWords[2];
  const t3 = targetWords[3];
  const t4 = targetWords[4];

  const cursor = new BatchAffineCursor(BATCH_AFFINE_SIZE);
  const scratch = new FastHash160Scratch();
  const candWords = new Int32Array(5);

  const totalRemaining = endKey - startKey + 1n;
  const firstActive = totalRemaining < BigInt(BATCH_AFFINE_SIZE) ? Number(totalRemaining) : BATCH_AFFINE_SIZE;
  cursor.initAt(startKey, firstActive);

  let baseKey = startKey;
  let activeCount = firstActive;
  let localBatch = 0;

  while (!shouldStop() && baseKey <= endKey) {
    const xs = cursor.xs;
    const ys = cursor.ys;

    for (let i = 0; i < activeCount; i++) {
      scratch.computeHash160Words(xs[i], ys[i], candWords);
      if (
        candWords[0] === t0 &&
        candWords[1] === t1 &&
        candWords[2] === t2 &&
        candWords[3] === t3 &&
        candWords[4] === t4
      ) {
        if (onBatchProcessed) {
          onBatchProcessed(localBatch + i + 1);
        }
        return baseKey + BigInt(i);
      }
    }

    localBatch += activeCount;
    if (localBatch >= reportBatchSize) {
      if (onBatchProcessed) {
        onBatchProcessed(localBatch);
      }
      localBatch = 0;
    }

    const nextBase = baseKey + BigInt(activeCount);
    if (nextBase > endKey) {
      break;
    }

    const rem = endKey - nextBase + 1n;
    activeCount = rem < BigInt(BATCH_AFFINE_SIZE) ? Number(rem) : BATCH_AFFINE_SIZE;
    cursor.stepBatch(activeCount, nextBase);
    baseKey = nextBase;
  }

  if (localBatch > 0 && onBatchProcessed) {
    onBatchProcessed(localBatch);
  }

  return null;
}
