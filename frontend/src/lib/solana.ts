import { Connection, Transaction } from '@solana/web3.js';
import { WalletContextState } from '@solana/wallet-adapter-react';

/**
 * Deserializes a backend-prepared unsigned Solana transaction, requests the user's
 * connected wallet signature, broadcasts to Solana Devnet, and awaits confirmation.
 */
export async function signSubmitAndConfirmBase64Tx(params: {
  unsignedTxBase64: string;
  connection: Connection;
  sendTransaction: WalletContextState['sendTransaction'];
}): Promise<string> {
  const rawBytes = Buffer.from(params.unsignedTxBase64, 'base64');
  const tx = Transaction.from(rawBytes);

  const signature = await params.sendTransaction(tx, params.connection, {
    skipPreflight: false,
    preflightCommitment: 'confirmed',
  });

  const latest = await params.connection.getLatestBlockhash('confirmed');
  const confirmation = await params.connection.confirmTransaction(
    {
      signature,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    },
    'confirmed'
  );

  if (confirmation.value.err) {
    throw new Error(
      `Solana Devnet rejected transaction ${signature}: ${JSON.stringify(confirmation.value.err)}`
    );
  }

  return signature;
}
