import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { CheckCircle2, Lock, Save, Shield } from 'lucide-react';
import { Agent, ProgramDescriptor } from '@solagent/shared';
import { api } from '../lib/api';
import { signSubmitAndConfirmBase64Tx } from '../lib/solana';
import { useSolagentRuntime } from '../context/WalletContext';

export function PermissionsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const { diagnostics } = useSolagentRuntime();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(id || '');
  const [programs, setPrograms] = useState<ProgramDescriptor[]>([]);

  const [allowedPrograms, setAllowedPrograms] = useState<string[]>([]);
  const [allowedInstructions, setAllowedInstructions] = useState<string[]>([]);
  const [maxSol, setMaxSol] = useState('0.05');
  const [maxDailyTxs, setMaxDailyTxs] = useState('10');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [agentRes, progRes] = await Promise.all([api.getAgents(), api.getPrograms()]);
      setAgents(agentRes.agents);
      setPrograms(progRes.programs);
      const targetId = id || agentRes.agents[0]?.id || '';
      setSelectedAgentId(targetId);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeAgent = agents.find((a) => a.id === selectedAgentId) || null;

  useEffect(() => {
    if (!activeAgent?.permissions) return;
    setAllowedPrograms(activeAgent.permissions.allowedPrograms);
    setAllowedInstructions(activeAgent.permissions.allowedInstructions);
    setMaxSol(String(activeAgent.permissions.maxLamportsPerTx / 1_000_000_000));
    setMaxDailyTxs(String(activeAgent.permissions.maxDailyTxs));
    setExpiresAtInput(
      activeAgent.permissions.expiresAt
        ? activeAgent.permissions.expiresAt.slice(0, 16)
        : ''
    );
  }, [activeAgent]);

  const toggleProgram = (programId: string) => {
    setAllowedPrograms((prev) =>
      prev.includes(programId) ? prev.filter((p) => p !== programId) : [...prev, programId]
    );
  };

  const toggleInstruction = (ixType: string) => {
    setAllowedInstructions((prev) =>
      prev.includes(ixType) ? prev.filter((i) => i !== ixType) : [...prev, ixType]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAgent) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const expiresIso = expiresAtInput ? new Date(expiresAtInput).toISOString() : null;
      await api.updatePermissions(activeAgent.id, {
        allowedPrograms,
        allowedInstructions,
        maxLamportsPerTx: Math.round(Number(maxSol || '0') * 1_000_000_000),
        maxDailyTxs: Math.max(1, Number(maxDailyTxs || '1')),
        expiresAt: expiresIso,
        requireUserApproval: true,
      });
      await loadAll();
      setMessage('Permission policy saved and active in Permission Engine.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncOnChain = async () => {
    if (!activeAgent || !publicKey) return;
    setSyncing(true);
    setError(null);
    setMessage(null);
    try {
      const prep = await api.prepareOnChainPermissionSync(activeAgent.id);
      const sig = await signSubmitAndConfirmBase64Tx({
        unsignedTxBase64: prep.unsignedTxBase64,
        connection,
        sendTransaction,
      });
      await api.confirmOnChainPermissionSync(activeAgent.id, sig, publicKey.toBase58());
      await loadAll();
      setMessage(`PermissionPolicy PDA synced on Solana Devnet: ${sig}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Permission Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure strict program allowlists, instruction types, value caps, quotas, and expiration.
          </p>
        </div>

        {agents.length > 0 && (
          <select
            value={selectedAgentId}
            onChange={(e) => {
              setSelectedAgentId(e.target.value);
              navigate(`/agents/${e.target.value}/permissions`);
            }}
            className="rounded-xl border border-slate-700 bg-obsidian px-3.5 py-2 text-sm text-white"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-[#14F195]/40 bg-[#14F195]/10 p-3 text-xs text-[#14F195]">
          <CheckCircle2 className="h-4 w-4" />
          {message}
        </div>
      )}

      {!activeAgent ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
          Create an agent first to configure its permission policy.
        </div>
      ) : (
        <form onSubmit={handleSave} className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#00E5FF]" />
              <span className="font-display text-lg font-semibold text-white">
                {activeAgent.name} Policy
              </span>
            </div>
            <span className="font-mono text-xs text-slate-400">
              Permission PDA: {activeAgent.permissions?.permissionPda}
            </span>
          </div>

          {/* Programs & Instructions */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Allowed Solana Programs & Instruction Types
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {programs.map((prog) => {
                const progChecked = allowedPrograms.includes(prog.id);
                return (
                  <div
                    key={prog.id}
                    className={`rounded-xl border p-4 transition ${
                      progChecked
                        ? 'border-[#00E5FF]/50 bg-[#00E5FF]/5'
                        : 'border-slate-800 bg-void/60'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={progChecked}
                        onChange={() => toggleProgram(prog.id)}
                        className="mt-1 accent-[#00E5FF]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">{prog.name}</p>
                        <p className="font-mono text-[11px] text-slate-400 truncate">{prog.id}</p>
                        <p className="mt-1 text-xs text-slate-400">{prog.description}</p>
                      </div>
                    </label>

                    <div className="mt-3 flex flex-wrap gap-2 pl-6">
                      {prog.instructions.map((ix) => {
                        const ixChecked = allowedInstructions.includes(ix.type);
                        return (
                          <label
                            key={ix.type}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                              ixChecked
                                ? 'border-[#14F195]/50 bg-[#14F195]/15 text-[#14F195]'
                                : 'border-slate-700 text-slate-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={ixChecked}
                              onChange={() => toggleInstruction(ix.type)}
                              className="accent-[#14F195]"
                            />
                            {ix.type}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Limits */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs uppercase text-slate-400">
                Max SOL per Transaction
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                max="10"
                value={maxSol}
                onChange={(e) => setMaxSol(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs uppercase text-slate-400">
                Max Daily Transactions
              </label>
              <input
                type="number"
                min="1"
                max="500"
                value={maxDailyTxs}
                onChange={(e) => setMaxDailyTxs(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs uppercase text-slate-400">
                Policy Expiration (UTC Local)
              </label>
              <input
                type="datetime-local"
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 font-mono text-xs text-white"
              />
            </div>
          </div>

          {/* Security Invariant */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-[#14F195]">
              <Lock className="h-4 w-4" />
              <span>
                <strong>Require User Wallet Approval: ENABLED (Locked)</strong> — AI agents can
                never bypass human signature authorization.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {diagnostics?.anchorProgramDeployed && publicKey && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncOnChain}
                className="rounded-xl border border-[#9945FF]/50 bg-[#9945FF]/15 px-4 py-2.5 text-xs font-semibold text-purple-200 hover:bg-[#9945FF]/25 disabled:opacity-50"
              >
                {syncing ? 'Syncing On-Chain...' : 'Sync Policy to Anchor PDA'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-5 py-2.5 font-display text-xs font-semibold text-[#05070e]"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Policy...' : 'Save Permission Policy'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
