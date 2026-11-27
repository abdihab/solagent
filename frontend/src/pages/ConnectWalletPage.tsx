import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { ArrowRight, CheckCircle2, Droplets, RefreshCw, Shield, Wallet } from 'lucide-react';
import { useSolagentRuntime } from '../context/WalletContext';
import { getSolanaExplorerAddressUrl } from '@solagent/shared';

export function ConnectWalletPage() {
  const { publicKey, connected, wallet, disconnect } = useWallet();
  const { connection } = useConnection();
  const { walletBalanceSol, refreshBalance } = useSolagentRuntime();
  const [airdropMsg, setAirdropMsg] = useState<string | null>(null);
  const [airdropLoading, setAirdropLoading] = useState(false);

  const handleRequestAirdrop = async () => {
    if (!publicKey) return;
    setAirdropLoading(true);
    setAirdropMsg(null);
    try {
      const sig = await connection.requestAirdrop(publicKey, 1 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, 'confirmed');
      await refreshBalance();
      setAirdropMsg(`Devnet airdrop confirmed (${sig.slice(0, 12)}...).`);
    } catch (err) {
      setAirdropMsg(
        `Devnet faucet request failed (${(err as Error).message}). Public Devnet RPC often rate-limits airdrops; use https://faucet.solana.com if needed.`
      );
    } finally {
      setAirdropLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Connect Solana Devnet Wallet</h1>
        <p className="mt-1 text-sm text-slate-400">
          Authorize agent ownership, permission updates, and proposal execution using your wallet.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[#9945FF]/30 bg-[#9945FF]/15 p-3 text-[#9945FF]">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Wallet Adapter</h2>
              <p className="text-xs text-slate-400">Supports Phantom, Solflare & Wallet Standard</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <WalletMultiButton />
            {connected && (
              <button
                type="button"
                onClick={() => disconnect()}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Disconnect
              </button>
            )}
          </div>

          {connected && publicKey ? (
            <div className="rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#14F195]">
                <CheckCircle2 className="h-4 w-4" />
                Connected via {wallet?.adapter.name || 'Solana Wallet'}
              </div>
              <p className="font-mono break-all text-slate-200">{publicKey.toBase58()}</p>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <span className="font-mono text-slate-300">
                  Balance:{' '}
                  <strong className="text-white">
                    {walletBalanceSol !== null ? `${walletBalanceSol.toFixed(4)} SOL` : 'Loading...'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={refreshBalance}
                  className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
                <a
                  href={getSolanaExplorerAddressUrl(publicKey.toBase58(), 'devnet')}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#00E5FF] hover:underline"
                >
                  Inspect on Explorer
                </a>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-void/60 p-4 text-xs text-slate-400">
              No wallet connected yet. Switch your browser wallet extension to{' '}
              <span className="font-mono text-[#00E5FF]">Devnet</span> and click the button above.
            </div>
          )}

          {connected && publicKey && (
            <div className="space-y-3 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={airdropLoading}
                  onClick={handleRequestAirdrop}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#00E5FF] transition hover:bg-[#00E5FF]/20 disabled:opacity-50"
                >
                  <Droplets className="h-4 w-4" />
                  {airdropLoading ? 'Requesting 1 Devnet SOL...' : 'Request 1 Devnet SOL Airdrop'}
                </button>
                <Link
                  to="/agents/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#05070e]"
                >
                  Create ResearchAgent
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {airdropMsg && <p className="text-xs text-slate-300">{airdropMsg}</p>}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[#14F195]/30 bg-[#14F195]/15 p-3 text-[#14F195]">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Non-Custodial Security Guarantees
              </h2>
              <p className="text-xs text-slate-400">How SOLAGENT protects user funds</p>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-slate-300">
            <li className="rounded-xl border border-slate-800 bg-void/60 p-3.5">
              <strong className="text-white">No Seed Phrases or Private Keys Stored:</strong> The
              backend prepares unsigned transactions and verifies signatures on Devnet RPC; only your
              wallet signs.
            </li>
            <li className="rounded-xl border border-slate-800 bg-void/60 p-3.5">
              <strong className="text-white">Owner-Scoped Authorization:</strong> Every agent PDA
              is deterministically bound to your wallet address (`[&quot;agent&quot;, owner, id]`).
            </li>
            <li className="rounded-xl border border-slate-800 bg-void/60 p-3.5">
              <strong className="text-white">Independent On-Chain Verification:</strong> Proposals
              are never marked complete until Solana Devnet RPC confirms transaction finality and
              signer identity.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
