import { Connection, PublicKey } from '@solana/web3.js';

const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const programId = process.env.SOLAGENT_PROGRAM_ID || 'CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk';

async function main() {
  const connection = new Connection(rpcUrl, 'confirmed');
  const slot = await connection.getSlot();
  const account = await connection.getAccountInfo(new PublicKey(programId));

  console.log('RPC URL:', rpcUrl);
  console.log('Current Devnet Slot:', slot);
  console.log('Program ID:', programId);
  console.log('Deployed & Executable:', Boolean(account && account.executable));
}

main().catch((err) => {
  console.error('Devnet check failed:', err.message);
  process.exit(1);
});
