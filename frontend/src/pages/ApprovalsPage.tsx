import { useCallback, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { CheckCircle2, ShieldCheck, Signature, XCircle } from 'lucide-react';
import { ActionProposal } from '@solagent/shared';
import { api } from '../lib/api';
import { signSubmitAndConfirmBase64Tx } from '../lib/solana';
import { useSolagentRuntime } from '../context/WalletContext';
import { ProposalInspector } from '../components/ProposalInspector';

const TABS = ['pending', 'approved', 'executed', 'blocked', 'rejected', 'all'] as const;

export function ApprovalsPage() {
  const { publicKey, connected, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const { refreshBalance } = useSolagentRuntime();

  const [tab, setTab] = useState<(typeof TABS)[number]>('pending');
  const [proposals, setProposals] = useState<ActionProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProposals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProposals(tab === 'all' ? undefined : { status: tab });
      setProposals(res.proposals);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadProposals();
  }, [loadProposals]);

  const handleApproveAndSign = async (proposal: ActionProposal) => {
    if (!connected || !publicKey) {
      setError('Connect your Solana Devnet wallet first to approve and sign transactions.');
      return;
    }
    if (publicKey.toBase58() !== proposal.ownerWallet) {
      setError(
        `Connected wallet (${publicKey.toBase58().slice(0, 6)}...) does not match agent owner (${proposal.ownerWallet.slice(0, 6)}...).`
      );
      return;
    }

    setBusyId(proposal.id);
    setError(null);
    setStatusMsg('Preparing fresh Solana Devnet transaction...');
    try {
      const prep = await api.approveProposal(proposal.id, publicKey.toBase58());
      setStatusMsg('Waiting for wallet signature & Devnet confirmation...');
      const signature = await signSubmitAndConfirmBase64Tx({
        unsignedTxBase64: prep.unsignedTxBase64,
        connection,
        sendTransaction,
      });

      setStatusMsg('Verifying confirmed transaction on Devnet RPC...');
      await api.confirmExecution(proposal.id, signature, publicKey.toBase58());
      await Promise.all([loadProposals(), refreshBalance()]);
      setStatusMsg(`Confirmed on Solana Devnet! Signature: ${signature}`);
    } catch (err) {
      setError((err as Error).message);
      setStatusMsg(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (proposal: ActionProposal) => {
    const owner = publicKey?.toBase58() || proposal.ownerWallet;
    setBusyId(proposal.id);
    setError(null);
    try {
      await api.rejectProposal(proposal.id, owner, 'Rejected by user during transaction review.');
      await loadProposals();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Transaction Approval Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect decoded instructions, verify permission checks, and sign approved transactions with your wallet.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-obsidian p-1">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs uppercase transition ${
                tab === t
                  ? 'bg-[#9945FF]/30 text-white border border-[#9945FF]/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#14F195]/40 bg-[#14F195]/10 p-4 text-xs text-[#14F195]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="break-all">{statusMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
          Loading transaction proposals...
        </div>
      ) : proposals.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#00E5FF]" />
          <p className="text-sm text-slate-300">No proposals in "{tab}" queue.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {proposals.map((proposal) => {
            const canAct = proposal.status === 'pending' || proposal.status === 'approved';
            const isBusy = busyId === proposal.id;

            return (
              <div key={proposal.id} className="glass-panel rounded-2xl p-6 space-y-5">
                <ProposalInspector proposal={proposal} />

                {canAct && (
                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-800 pt-4">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReject(proposal)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Proposal
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApproveAndSign(proposal)}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#00E5FF] to-[#14F195] px-5 py-2.5 font-display text-xs font-semibold text-[#05070e] shadow-glowCyan disabled:opacity-50"
                    >
                      <Signature className="h-4 w-4" />
                      {isBusy ? 'Signing & Confirming...' : 'Approve & Sign with Wallet'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
