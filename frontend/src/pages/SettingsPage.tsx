import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Database, RefreshCw, Server, Terminal } from 'lucide-react';
import { api } from '../lib/api';
import { useSolagentRuntime } from '../context/WalletContext';

export function SettingsPage() {
  const { diagnostics, refreshDiagnostics } = useSolagentRuntime();
  const [rpcUrl, setRpcUrl] = useState('');
  const [programId, setProgramId] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (diagnostics) {
      setRpcUrl(diagnostics.rpcUrl);
      setProgramId(diagnostics.solagentProgramId);
    }
  }, [diagnostics]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setError(null);
    try {
      await api.updateSettings({
        solanaRpcUrl: rpcUrl.trim(),
        solagentProgramId: programId.trim(),
      });
      await refreshDiagnostics();
      setMsg('Runtime Solana settings updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Platform Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Live diagnostics for Solana Devnet RPC, Anchor smart contract deployment, DB, and AI engine.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshDiagnostics}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Status
        </button>
      </div>

      {/* Live Status Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
            <Server className="h-4 w-4 text-[#00E5FF]" />
            Solana Devnet RPC
          </div>
          <p className="font-display text-lg font-semibold text-white">
            {diagnostics?.rpcReachable ? 'Connected' : 'Unreachable'}
          </p>
          <p className="font-mono text-xs text-slate-400">
            Slot: {diagnostics?.rpcSlot?.toLocaleString() ?? '—'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
            <Database className="h-4 w-4 text-[#9945FF]" />
            Database Adapter
          </div>
          <p className="font-display text-lg font-semibold uppercase text-white">
            {diagnostics?.databaseProvider || diagnostics?.databaseDriver || '—'}
          </p>
          <p className="text-xs text-slate-400">
            {diagnostics?.databaseProvider === 'supabase'
              ? 'Connected to Supabase PostgreSQL'
              : 'Set SUPABASE_DB_URL or DATABASE_URL in .env for Supabase'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
            <Cpu className="h-4 w-4 text-[#14F195]" />
            AI Agent Engine
          </div>
          <p className="font-display text-lg font-semibold uppercase text-white">
            {diagnostics?.activeAiProvider || '—'}
          </p>
          <p className="font-mono text-xs text-slate-400">
            Model: {diagnostics?.activeAiModel || '—'} (
            {diagnostics?.aiConfigured ? 'API Key Active' : 'No External Key'})
          </p>
        </div>
      </div>

      {/* Anchor Program Status */}
      <div className="glass-panel rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-base font-semibold text-white">
            <Terminal className="h-5 w-5 text-[#9945FF]" />
            SOLAGENT Anchor Smart Contract Status
          </div>
          <span
            className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${
              diagnostics?.anchorProgramDeployed
                ? 'bg-[#14F195]/15 text-[#14F195]'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {diagnostics?.anchorProgramDeployed
              ? 'DEPLOYED ON DEVNET'
              : 'NOT YET DEPLOYED ON DEVNET'}
          </span>
        </div>

        <p className="text-xs text-slate-300">
          {diagnostics?.anchorProgramDeployed
            ? 'The Anchor program is live and executable on Devnet. You can register AgentAccount and PermissionPolicy PDAs directly from Agent Details and Permissions.'
            : 'Native Solana Devnet actions (SPL Memo & System Program transfers) work immediately. To also execute custom Anchor PDA registry instructions on Devnet, run `blockchain/scripts/deploy-devnet.sh` inside WSL2/Linux with Anchor CLI installed and update SOLAGENT_PROGRAM_ID.'}
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#14F195]/40 bg-[#14F195]/10 p-3 text-xs text-[#14F195]">
          <CheckCircle2 className="h-4 w-4" />
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="glass-panel rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">Runtime Configuration</h2>
        <div>
          <label className="block text-xs uppercase text-slate-400">Solana Devnet RPC URL</label>
          <input
            type="url"
            required
            value={rpcUrl}
            onChange={(e) => setRpcUrl(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 font-mono text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs uppercase text-slate-400">SOLAGENT Anchor Program ID</label>
          <input
            type="text"
            required
            value={programId}
            onChange={(e) => setProgramId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-700 bg-void px-3.5 py-2.5 font-mono text-xs text-white"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-5 py-2.5 font-display text-xs font-semibold text-[#05070e]"
          >
            {saving ? 'Updating...' : 'Apply Runtime Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
