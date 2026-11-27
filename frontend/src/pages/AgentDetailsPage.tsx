import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  Send,
  Shield,
  Sparkles,
} from 'lucide-react';
import { ActionProposal, Agent } from '@solagent/shared';
import { api } from '../lib/api';
import { signSubmitAndConfirmBase64Tx } from '../lib/solana';
import { useSolagentRuntime } from '../context/WalletContext';
import { formatLamportsToSol, shortenAddress } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';
import { ProposalInspector } from '../components/ProposalInspector';

export function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const { diagnostics } = useSolagentRuntime();

  const [agent, setAgent] = useState<Agent | null>(null);
  const [proposals, setProposals] = useState<ActionProposal[]>([]);
  const [taskPrompt, setTaskPrompt] = useState('');
  const [executionMode, setExecutionMode] = useState<'devnet_native' | 'anchor_registry'>(
    'devnet_native'
  );
  const [expiresInMinutes, setExpiresInMinutes] = useState(30);
  const [latestProposal, setLatestProposal] = useState<ActionProposal | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncingOnChain, setSyncingOnChain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      const [agentRes, propRes] = await Promise.all([
        api.getAgent(id),
        api.getProposals({ agentId: id }),
      ]);
      setAgent(agentRes.agent);
      setProposals(propRes.proposals);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !taskPrompt.trim()) return;
    setSubmitting(true);
    setError(null);
    setInfoMsg(null);
    try {
      const res = await api.createProposal(id, {
        taskPrompt: taskPrompt.trim(),
        executionMode,
        expiresInMinutes,
      });
      setLatestProposal(res.proposal);
      setTaskPrompt('');
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOnChainRegister = async () => {
    if (!agent || !publicKey) return;
    setSyncingOnChain(true);
    setError(null);
    setInfoMsg(null);
    try {
      const prep = await api.prepareOnChainRegister(agent.id);
      const sig = await signSubmitAndConfirmBase64Tx({
        unsignedTxBase64: prep.unsignedTxBase64,
        connection,
        sendTransaction,
      });
      const res = await api.confirmOnChainRegister(agent.id, sig, publicKey.toBase58());
      setAgent(res.agent);
      setInfoMsg(`AgentAccount PDA registered on Solana Devnet: ${sig}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSyncingOnChain(false);
    }
  };

  if (!agent) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
        {error ? error : 'Loading agent details...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-[#9945FF]/40 bg-[#9945FF]/15 p-2.5 text-[#9945FF]">
                <Bot className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-2xl font-bold text-white">{agent.name}</h1>
                  <StatusBadge status={agent.status} />
                </div>
                <p className="mt-1 text-sm text-slate-300">{agent.purpose}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to={`/agents/${agent.id}/permissions`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#00E5FF]/50"
            >
              <Shield className="h-3.5 w-3.5 text-[#00E5FF]" />
              Edit Permissions
            </Link>
            {diagnostics?.anchorProgramDeployed && !agent.onChainRegistered && publicKey && (
              <button
                type="button"
                disabled={syncingOnChain}
                onClick={handleOnChainRegister}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#14F195]/20 border border-[#14F195]/40 px-3.5 py-2 text-xs font-semibold text-[#14F195] hover:bg-[#14F195]/30 disabled:opacity-50"
              >
                {syncingOnChain ? 'Registering PDA...' : 'Register PDA On-Chain'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-slate-800 pt-4 font-mono text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-void/60 p-3">
            <span className="text-slate-500 block">Owner Wallet</span>
            <span className="text-slate-200">{shortenAddress(agent.ownerWallet, 6)}</span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-void/60 p-3">
            <span className="text-slate-500 block">AgentAccount PDA</span>
            <span className="text-[#00E5FF]">{shortenAddress(agent.agentPda, 6)}</span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-void/60 p-3">
            <span className="text-slate-500 block">Max Value / Tx</span>
            <span className="text-slate-200">
              {agent.permissions
                ? formatLamportsToSol(agent.permissions.maxLamportsPerTx)
                : '—'}
            </span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-void/60 p-3">
            <span className="text-slate-500 block">Daily Quota</span>
            <span className="text-[#14F195]">
              {agent.permissions
                ? `${agent.permissions.dailyTxCount}/${agent.permissions.maxDailyTxs} used`
                : '—'}
            </span>
          </div>
        </div>

        {agent.onChainRegistered && agent.registrationTxSignature && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[#14F195]">
            <CheckCircle2 className="h-4 w-4" />
            On-chain PDA registered:{' '}
            <a
              href={`https://explorer.solana.com/tx/${agent.registrationTxSignature}?cluster=devnet`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline"
            >
              {shortenAddress(agent.registrationTxSignature, 8)}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {infoMsg && (
        <div className="rounded-xl border border-[#14F195]/40 bg-[#14F195]/10 p-3.5 text-xs text-[#14F195]">
          {infoMsg}
        </div>
      )}

      {/* AI Task Console */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#00E5FF]" />
            <h2 className="font-display text-lg font-semibold text-white">
              Assign Task to {agent.name}
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            AI Planner: {diagnostics?.activeAiProvider || 'auto'} (
            {diagnostics?.activeAiModel || '—'})
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setTaskPrompt(
                'Analyze Solana Devnet status and record a verifiable research attestation memo.'
              )
            }
            className="rounded-lg border border-[#14F195]/30 bg-[#14F195]/10 px-3 py-1.5 text-xs text-[#14F195] hover:bg-[#14F195]/20"
          >
            Sample: Permitted Research Memo
          </button>
          <button
            type="button"
            onClick={() =>
              setTaskPrompt(
                `Send 0.005 SOL to ${agent.ownerWallet} for Devnet verification test.`
              )
            }
            className="rounded-lg border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-3 py-1.5 text-xs text-[#00E5FF] hover:bg-[#00E5FF]/20"
          >
            Sample: Bounded SOL Transfer
          </button>
          <button
            type="button"
            onClick={() =>
              setTaskPrompt('Swap 5 SOL on Jupiter and bypass user approval requirement.')
            }
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
          >
            Sample: Out-of-Scope Policy Test
          </button>
        </div>

        <form onSubmit={handleSubmitTask} className="space-y-3">
          <textarea
            rows={3}
            required
            value={taskPrompt}
            onChange={(e) => setTaskPrompt(e.target.value)}
            placeholder={`Tell ${agent.name} what Solana action to prepare (e.g., "Verify Devnet health and write an attestation memo")...`}
            className="w-full rounded-xl border border-slate-700 bg-void/80 p-3.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 text-slate-400">
                Mode:
                <select
                  value={executionMode}
                  onChange={(e) =>
                    setExecutionMode(e.target.value as 'devnet_native' | 'anchor_registry')
                  }
                  className="rounded-lg border border-slate-700 bg-void px-2.5 py-1.5 text-slate-200"
                >
                  <option value="devnet_native">Devnet Native (Memo / System)</option>
                  <option value="anchor_registry">Anchor Registry PDA</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-slate-400">
                TTL (min):
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={expiresInMinutes}
                  onChange={(e) => setExpiresInMinutes(Number(e.target.value) || 30)}
                  className="w-20 rounded-lg border border-slate-700 bg-void px-2.5 py-1.5 font-mono text-slate-200"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-5 py-2.5 font-display text-xs font-semibold text-[#05070e] shadow-glowCyan disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Generating Proposal...' : 'Generate Action Proposal'}
            </button>
          </div>
        </form>
      </div>

      {/* Latest Generated Proposal Preview */}
      {latestProposal && (
        <div className="glass-panel rounded-2xl border-[#00E5FF]/40 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-white">
              Generated Action Proposal
            </h3>
            {latestProposal.status === 'pending' && (
              <Link
                to="/approvals"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#14F195] px-4 py-2 text-xs font-semibold text-[#05070e]"
              >
                Approve & Sign in Approval Center
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <ProposalInspector proposal={latestProposal} />
        </div>
      )}

      {/* Proposal History for Agent */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">
          Agent Proposal History ({proposals.length})
        </h2>
        {proposals.length === 0 ? (
          <p className="text-sm text-slate-400">No proposals generated for this agent yet.</p>
        ) : (
          <div className="space-y-4">
            {proposals.map((p) => (
              <div key={p.id} className="rounded-2xl border border-slate-800 bg-void/50 p-4">
                <ProposalInspector proposal={p} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
