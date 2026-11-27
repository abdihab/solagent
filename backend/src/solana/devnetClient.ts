import { Connection, PublicKey } from '@solana/web3.js';

export interface VerifiedTransactionResult {
  confirmed: boolean;
  slot: number;
  blockTime: number | null;
  feeLamports: number;
  programIds: string[];
}

export interface SolanaClient {
  readonly rpcUrl: string;
  getNetworkStatus(solagentProgramId: string): Promise<{
    rpcReachable: boolean;
    slot: number | null;
    anchorProgramDeployed: boolean;
  }>;
  getWalletBalance(walletAddress: string): Promise<{ lamports: number; sol: number }>;
  getLatestBlockhash(): Promise<{ blockhash: string; lastValidBlockHeight: number }>;
  verifyConfirmedTransaction(params: {
    signature: string;
    expectedSigner: string;
    expectedProgramId: string;
  }): Promise<VerifiedTransactionResult>;
  inspectSignature(signature: string): Promise<{
    found: boolean;
    confirmed: boolean;
    err: unknown;
    slot: number | null;
    blockTime: number | null;
    feeLamports: number | null;
    programIds: string[];
  }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class DevnetSolanaClient implements SolanaClient {
  private connection: Connection;
  public rpcUrl: string;

  constructor(rpcUrl: string) {
    this.rpcUrl = rpcUrl;
    this.connection = new Connection(rpcUrl, 'confirmed');
  }

  setRpcUrl(nextUrl: string): void {
    this.rpcUrl = nextUrl;
    this.connection = new Connection(nextUrl, 'confirmed');
  }

  async getNetworkStatus(solagentProgramId: string): Promise<{
    rpcReachable: boolean;
    slot: number | null;
    anchorProgramDeployed: boolean;
  }> {
    try {
      const slot = await this.connection.getSlot('confirmed');
      let anchorProgramDeployed = false;
      try {
        const info = await this.connection.getAccountInfo(new PublicKey(solagentProgramId), 'confirmed');
        anchorProgramDeployed = Boolean(info && info.executable);
      } catch {
        anchorProgramDeployed = false;
      }
      return { rpcReachable: true, slot, anchorProgramDeployed };
    } catch {
      return { rpcReachable: false, slot: null, anchorProgramDeployed: false };
    }
  }

  async getWalletBalance(walletAddress: string): Promise<{ lamports: number; sol: number }> {
    const lamports = await this.connection.getBalance(new PublicKey(walletAddress), 'confirmed');
    return { lamports, sol: lamports / 1_000_000_000 };
  }

  async getLatestBlockhash(): Promise<{ blockhash: string; lastValidBlockHeight: number }> {
    const res = await this.connection.getLatestBlockhash('confirmed');
    return {
      blockhash: res.blockhash,
      lastValidBlockHeight: res.lastValidBlockHeight,
    };
  }

  async inspectSignature(signature: string): Promise<{
    found: boolean;
    confirmed: boolean;
    err: unknown;
    slot: number | null;
    blockTime: number | null;
    feeLamports: number | null;
    programIds: string[];
  }> {
    const tx = await this.connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });

    if (!tx) {
      return {
        found: false,
        confirmed: false,
        err: null,
        slot: null,
        blockTime: null,
        feeLamports: null,
        programIds: [],
      };
    }

    const keys = tx.transaction.message.getAccountKeys({
      accountKeysFromLookups: tx.meta?.loadedAddresses,
    });
    const programIds = Array.from(
      new Set(
        tx.transaction.message.compiledInstructions
          .map((ix) => keys.get(ix.programIdIndex)?.toBase58())
          .filter((v): v is string => Boolean(v))
      )
    );

    return {
      found: true,
      confirmed: tx.meta?.err === null,
      err: tx.meta?.err ?? null,
      slot: tx.slot,
      blockTime: tx.blockTime ?? null,
      feeLamports: tx.meta?.fee ?? null,
      programIds,
    };
  }

  /**
   * Independently verifies on Solana Devnet that:
   * 1. The transaction exists and succeeded (`meta.err === null`).
   * 2. The expected owner wallet is a verified signer.
   * 3. The expected target program was executed.
   */
  async verifyConfirmedTransaction(params: {
    signature: string;
    expectedSigner: string;
    expectedProgramId: string;
  }): Promise<VerifiedTransactionResult> {
    let tx = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      tx = await this.connection.getTransaction(params.signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      });
      if (tx) break;
      await sleep(1200);
    }

    if (!tx) {
      throw new Error(
        `Transaction ${params.signature} was not found as confirmed on Solana (${this.rpcUrl}).`
      );
    }

    if (tx.meta?.err !== null) {
      throw new Error(
        `Transaction ${params.signature} failed on Solana: ${JSON.stringify(tx.meta?.err)}`
      );
    }

    const keys = tx.transaction.message.getAccountKeys({
      accountKeysFromLookups: tx.meta?.loadedAddresses,
    });
    const numRequiredSignatures = tx.transaction.message.header.numRequiredSignatures;
    const signers: string[] = [];
    for (let i = 0; i < numRequiredSignatures; i++) {
      const k = keys.get(i);
      if (k) signers.push(k.toBase58());
    }

    if (!signers.includes(params.expectedSigner)) {
      throw new Error(
        `Transaction signer mismatch: expected ${params.expectedSigner}, found [${signers.join(', ')}].`
      );
    }

    const programIds = Array.from(
      new Set(
        tx.transaction.message.compiledInstructions
          .map((ix) => keys.get(ix.programIdIndex)?.toBase58())
          .filter((v): v is string => Boolean(v))
      )
    );

    if (!programIds.includes(params.expectedProgramId)) {
      throw new Error(
        `Program mismatch: expected ${params.expectedProgramId}, executed [${programIds.join(', ')}].`
      );
    }

    return {
      confirmed: true,
      slot: tx.slot,
      blockTime: tx.blockTime ?? null,
      feeLamports: tx.meta?.fee ?? 0,
      programIds,
    };
  }
}
