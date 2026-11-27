import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { Bot, Shield, Sparkles } from 'lucide-react';
import {
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_SYSTEM_PROGRAM_ID,
  deriveAllAgentPdas,
} from '@solagent/shared';
import { api } from '../lib/api';
import { useSolagentRuntime } from '../context/WalletContext';

export function CreateAgentPage() {
  const navigate = useNavigate();
  const { publicKey } = useWallet();
  const { diagnostics } = useSolagentRuntime();

  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [behaviorPrompt, setBehaviorPrompt] = useState(
    'Analyze user instructions carefully, propose minimal least-privilege Solana Devnet actions, and never exceed configured caps.'
  );
  const [ownerWallet, setOwnerWallet] = useState('');
  const [allowMemo, setAllowMemo] = useState(true);
  const [allowSystemTransfer, setAllowSystemTransfer] = useState(false);
  const [maxSol, setMaxSol] = useState('0.05');
  const [maxDailyTxs, setMaxDailyTxs] = useState('10');
  const [expiryHours, setExpiryHours] = useState('168');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (publicKey && !ownerWallet) {
      setOwnerWallet(publicKey.toBase58());
    }
  }, [publicKey, ownerWallet]);

  const applyResearchPreset = () => {
    setName('ResearchAgent');
    setPurpose(
      'Evaluates Solana Devnet metrics and records verifiable research attestations via SPL Memo within strict permission boundaries.'
    );
    setAllowMemo(true);
    setAllowSystemTransfer(false);
    setMaxSol('0.05');
    setMaxDailyTxs('10');
  };

  let previewPda: string | null = null;
  if (ownerWallet && name.trim().length >= 2) {
    try {
      const slugPreview = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 22) || 'agent';
      previewPda = deriveAllAgentPdas(
        ownerWallet,
        `${slugPreview}-preview`,
        diagnostics?.solagentProgramId
      ).agentPda;
    } catch {
      previewPda = null;
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const allowedPrograms: string[] = [];
    const allowedInstructions: string[] = [];
    if (allowMemo) {
      allowedPrograms.push(SOLANA_MEMO_PROGRAM_ID);
      allowedInstructions.push('memo:record');
    }
    if (allowSystemTransfer) {
      allowedPrograms.push(SOLANA_SYSTEM_PROGRAM_ID);
      allowedInstructions.push('system:transfer');
    }

    if (allowedPrograms.length === 0) {
      setError('Select at least one permitted Solana program.');
      return;
    }

    setSubmitting(true);
    try {
      const hours = Number(expiryHours);
      const expiresAt =
        hours > 0 ? new Date(Date.now() + hours * 3600 * 1000).toISOString() : null;

      const res = await api.createAgent({
        name: name.trim(),
        purpose: purpose.trim(),
        behaviorPrompt: behaviorPrompt.trim(),
        ownerWallet: ownerWallet.trim(),
        initialPermissions: {
          allowedPrograms,
          allowedInstructions,
          maxLamportsPerTx: Math.round(Number(maxSol || '0') * 1_000_000_000),
          maxDailyTxs: Math.max(1, Number(maxDailyTxs || '10')),
          expiresAt,
          requireUserApproval: true,
        },
      });
      navigate(`/agents/${res.agent.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Create AI Agent</h1>
          <p className="mt-1 text-sm text-slate-400">
            Register an agent identity, bind an owner-controlled Solana wallet, and set guardrails.
          </p>
        </div>
        <button
          type="button"
          onClick={applyResearchPreset}
          className="inline-flex items-center gap-2 rounded-xl border border-[#9945FF]/50 bg-[#9945FF]/15 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:bg-[#9945FF]/25"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#00E5FF]" />
          Load ResearchAgent Preset
        </button>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-6 space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Agent Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. ResearchAgent"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void/80 px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Owner Wallet (Devnet Authority)
            </label>
            <input
              type="text"
              required
              value={ownerWallet}
              onChange={(e) => setOwnerWallet(e.target.value)}
              placeholder="Connect wallet or paste Solana public key"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void/80 px-3.5 py-2.5 font-mono text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Purpose & Scope
          </label>
          <textarea
            required
            rows={2}
            minLength={5}
            maxLength={256}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Describe what tasks this agent performs on Solana..."
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void/80 px-3.5 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
            AI Behavior System Instructions
          </label>
          <textarea
            rows={2}
            value={behaviorPrompt}
            onChange={(e) => setBehaviorPrompt(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void/80 px-3.5 py-2.5 text-xs text-slate-200 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-slate-800 bg-void/60 p-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00E5FF]">
            <Shield className="h-4 w-4" />
            Initial Permission Guardrails
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-obsidian/80 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={allowMemo}
                onChange={(e) => setAllowMemo(e.target.checked)}
                className="mt-0.5 accent-[#14F195]"
              />
              <div>
                <span className="font-semibold text-white">SPL Memo Program (`memo:record`)</span>
                <p className="text-slate-400">Write verifiable attestations & research notes.</p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-obsidian/80 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={allowSystemTransfer}
                onChange={(e) => setAllowSystemTransfer(e.target.checked)}
                className="mt-0.5 accent-[#00E5FF]"
              />
              <div>
                <span className="font-semibold text-white">
                  System Program (`system:transfer`)
                </span>
                <p className="text-slate-400">Allow bounded Devnet SOL transfers.</p>
              </div>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] uppercase text-slate-400">
                Max SOL / Tx
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                max="10"
                value={maxSol}
                onChange={(e) => setMaxSol(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-void px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase text-slate-400">
                Max Daily Txs
              </label>
              <input
                type="number"
                min="1"
                max="500"
                value={maxDailyTxs}
                onChange={(e) => setMaxDailyTxs(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-void px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase text-slate-400">
                Policy Expiry (Hours)
              </label>
              <input
                type="number"
                min="1"
                max="8760"
                value={expiryHours}
                onChange={(e) => setExpiryHours(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-void px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>
        </div>

        {previewPda && (
          <div className="rounded-xl border border-[#9945FF]/30 bg-[#9945FF]/10 px-4 py-3 font-mono text-xs text-purple-200">
            Deterministic PDA Schema Preview: {previewPda}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#00E5FF] to-[#14F195] px-6 py-3 font-display text-sm font-semibold text-[#05070e] shadow-glowCyan disabled:opacity-50"
          >
            <Bot className="h-4 w-4" />
            {submitting ? 'Creating Agent...' : 'Register AI Agent'}
          </button>
        </div>
      </form>
    </div>
  );
}
