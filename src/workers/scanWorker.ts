import {
  BATCH_AFFINE_SIZE,
  BatchAffineCursor,
  FastHash160Scratch,
  randomScalarInRange,
  targetHash160ToWords,
} from '../crypto/fastBatchEngine';
import {
  choosePermutationBlockSize,
  computeTotalBlocks,
  getPermutedBlockBounds,
} from '../crypto/feistelPermutation';
import type { SearchStrategy } from '../domain/models';

export interface WorkerStartMessage {
  type: 'START';
  workerIndex: number;
  startHex: string;
  endHex: string;
  targetHash160: Uint8Array;
  strategy: SearchStrategy;
  yieldEveryBatches: number;
  yieldMillis: number;
  logicalBlockStartHex?: string;
  logicalBlockStepHex?: string;
  permutationSeedHex?: string;
}

export interface WorkerStopMessage {
  type: 'STOP';
}

export type WorkerIncomingMessage = WorkerStartMessage | WorkerStopMessage;

export type WorkerOutgoingMessage =
  | {
      type: 'PROGRESS';
      workerIndex: number;
      deltaChecked: number;
      currentHex: string;
      anchorHex: string;
      isNewAnchor: boolean;
      completedLogicalBlockHex?: string;
    }
  | {
      type: 'MATCH';
      workerIndex: number;
      privateKeyHex: string;
      deltaChecked: number;
      currentHex: string;
    }
  | {
      type: 'DONE';
      workerIndex: number;
      deltaChecked: number;
      currentHex: string;
      completedLogicalBlockHex?: string;
    }
  | { type: 'ERROR'; workerIndex: number; message: string };

const REPORT_BATCH_THRESHOLD = 16384;
const LARGE_RANDOM_BURST = 16384;
const SMALL_RANDOM_BURST = 64;

let stopRequested = false;

const yieldChannel = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;

function yieldZeroClamp(): Promise<void> {
  if (!yieldChannel) {
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return new Promise<void>((resolve) => {
    yieldChannel.port1.onmessage = () => resolve();
    yieldChannel.port2.postMessage(null);
  });
}

async function cooperativeYield(yieldMillis: number): Promise<void> {
  if (yieldMillis <= 0) {
    await yieldZeroClamp();
  } else {
    await new Promise<void>((resolve) => setTimeout(resolve, yieldMillis));
  }
}

self.onmessage = (event: MessageEvent<WorkerIncomingMessage>) => {
  const msg = event.data;
  if (msg.type === 'STOP') {
    stopRequested = true;
    return;
  }
  if (msg.type === 'START') {
    stopRequested = false;
    void runSlice(msg);
  }
};

async function runSlice(msg: WorkerStartMessage): Promise<void> {
  try {
    const startKey = BigInt(`0x${msg.startHex}`);
    const endKey = BigInt(`0x${msg.endHex}`);
    const targetWords = targetHash160ToWords(msg.targetHash160);
    const t0 = targetWords[0];
    const t1 = targetWords[1];
    const t2 = targetWords[2];
    const t3 = targetWords[3];
    const t4 = targetWords[4];

    const cursor = new BatchAffineCursor(BATCH_AFFINE_SIZE);
    const scratch = new FastHash160Scratch();
    const candWords = new Int32Array(5);

    let pendingProgress = 0;
    let totalBatches = 0;
    let lastYieldTime = performance.now();
    let lastKey = startKey;
    let completedLogicalBlockHex: string | undefined = msg.logicalBlockStartHex;

    const maybeYield = async (): Promise<void> => {
      if (msg.yieldEveryBatches > 0 && totalBatches % msg.yieldEveryBatches === 0) {
        await cooperativeYield(msg.yieldMillis);
        lastYieldTime = performance.now();
        return;
      }
      const now = performance.now();
      if (now - lastYieldTime >= 80) {
        await yieldZeroClamp();
        lastYieldTime = performance.now();
      }
    };

    const scanWindow = async (
      windowStart: bigint,
      windowEnd: bigint,
      announceAnchor: boolean
    ): Promise<bigint | null> => {
      const remFirst = windowEnd - windowStart + 1n;
      let activeCount =
        remFirst < BigInt(BATCH_AFFINE_SIZE) ? Number(remFirst) : BATCH_AFFINE_SIZE;
      cursor.initAt(windowStart, activeCount);

      const anchorHex = windowStart.toString(16);
      let isFirstReportForAnchor = announceAnchor;
      let baseKey = windowStart;

      while (!stopRequested && baseKey <= windowEnd) {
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
            const matchedKey = baseKey + BigInt(i);
            lastKey = matchedKey;
            pendingProgress += i + 1;
            return matchedKey;
          }
        }

        lastKey = baseKey + BigInt(activeCount - 1);
        pendingProgress += activeCount;
        totalBatches++;

        if (pendingProgress >= REPORT_BATCH_THRESHOLD || isFirstReportForAnchor) {
          const progressMsg: WorkerOutgoingMessage = {
            type: 'PROGRESS',
            workerIndex: msg.workerIndex,
            deltaChecked: pendingProgress,
            currentHex: lastKey.toString(16),
            anchorHex,
            isNewAnchor: isFirstReportForAnchor,
            completedLogicalBlockHex,
          };
          self.postMessage(progressMsg);
          pendingProgress = 0;
          isFirstReportForAnchor = false;
          await maybeYield();
        } else if (msg.yieldEveryBatches === 1 || performance.now() - lastYieldTime >= 80) {
          await maybeYield();
        }

        const nextBase = baseKey + BigInt(activeCount);
        if (nextBase > windowEnd) {
          break;
        }

        const rem = windowEnd - nextBase + 1n;
        activeCount = rem < BigInt(BATCH_AFFINE_SIZE) ? Number(rem) : BATCH_AFFINE_SIZE;
        cursor.stepBatch(activeCount, nextBase);
        baseKey = nextBase;
      }

      return null;
    };

    if (msg.strategy === 'ZERO_OVERLAP') {
      const totalKeys = endKey - startKey + 1n;
      const blockSize = choosePermutationBlockSize(totalKeys);
      const totalBlocks = computeTotalBlocks(totalKeys, blockSize);
      const seed = BigInt(`0x${msg.permutationSeedHex || '0123456789abcdef'}`);
      let logicalIdx = msg.logicalBlockStartHex
        ? BigInt(`0x${msg.logicalBlockStartHex}`)
        : BigInt(msg.workerIndex);
      const step = msg.logicalBlockStepHex ? BigInt(`0x${msg.logicalBlockStepHex}`) : 1n;
      completedLogicalBlockHex = logicalIdx.toString(16);

      while (!stopRequested && logicalIdx < totalBlocks) {
        const bounds = getPermutedBlockBounds(
          startKey,
          endKey,
          blockSize,
          totalBlocks,
          logicalIdx,
          seed
        );
        const match = await scanWindow(bounds.blockStart, bounds.blockEnd, true);
        if (match !== null) {
          const out: WorkerOutgoingMessage = {
            type: 'MATCH',
            workerIndex: msg.workerIndex,
            privateKeyHex: match.toString(16).padStart(64, '0'),
            deltaChecked: pendingProgress,
            currentHex: match.toString(16),
          };
          self.postMessage(out);
          return;
        }
        if (!stopRequested) {
          logicalIdx += step;
          completedLogicalBlockHex = logicalIdx.toString(16);
        }
      }
    } else if (msg.strategy === 'RANDOM') {
      const span = endKey - startKey + 1n;
      const burstSize =
        span <= 256n
          ? 1n
          : span <= 8192n
            ? BigInt(SMALL_RANDOM_BURST)
            : BigInt(LARGE_RANDOM_BURST);

      while (!stopRequested) {
        const anchor = randomScalarInRange(startKey, endKey);
        const burstEnd = anchor + burstSize - 1n;
        const clampedEnd = burstEnd > endKey ? endKey : burstEnd;
        const match = await scanWindow(anchor, clampedEnd, true);
        if (match !== null) {
          const out: WorkerOutgoingMessage = {
            type: 'MATCH',
            workerIndex: msg.workerIndex,
            privateKeyHex: match.toString(16).padStart(64, '0'),
            deltaChecked: pendingProgress,
            currentHex: match.toString(16),
          };
          self.postMessage(out);
          return;
        }
      }
    } else {
      const match = await scanWindow(startKey, endKey, false);
      if (match !== null) {
        const out: WorkerOutgoingMessage = {
          type: 'MATCH',
          workerIndex: msg.workerIndex,
          privateKeyHex: match.toString(16).padStart(64, '0'),
          deltaChecked: pendingProgress,
          currentHex: match.toString(16),
        };
        self.postMessage(out);
        return;
      }
    }

    const doneMsg: WorkerOutgoingMessage = {
      type: 'DONE',
      workerIndex: msg.workerIndex,
      deltaChecked: pendingProgress,
      currentHex: lastKey.toString(16),
      completedLogicalBlockHex,
    };
    self.postMessage(doneMsg);
  } catch (err) {
    const errMsg: WorkerOutgoingMessage = {
      type: 'ERROR',
      workerIndex: msg.workerIndex,
      message: err instanceof Error ? err.message : 'Worker execution failure',
    };
    self.postMessage(errMsg);
  }
}
