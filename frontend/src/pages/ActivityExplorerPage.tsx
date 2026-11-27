import React, { useCallback, useEffect, useState } from 'react';
import { Activity, ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { ActivityLogEntry } from '@solagent/shared';
import { api } from '../lib/api';
import { formatDateTime, shortenAddress } from '../lib/format';

export function ActivityExplorerPage() {
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [filterType, setFilterType] = useState<string>('all');
  const [sigInput, setSigInput] = useState('');
  const [inspectionResult, setInspectionResult] = useState<{
    signature: string;
    found: boolean;
    confirmed: boolean;
    slot: number | null;
    feeLamports: number | null;
    programIds: string[];
  } | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    try {
      const res = await api.getActivity(100);
      setLogs(res.activity);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const inspectTx = async (signature: string) => {
    if (!signature.trim()) return;
    setInspecting(true);
    setError(null);
    try {
      const res = await api.inspectSignature(signature.trim());
      setInspectionResult({ signature: signature.trim(), ...res });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setInspecting(false);
    }
  };

  const handleInspectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    inspectTx(sigInput);
  };

  const filteredLogs =
    filterType === 'all' ? logs : logs.filter((item) => item.eventType === filterType);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Blockchain Activity Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Auditable event stream with direct Solana Devnet RPC verification and Explorer links.
          </p>
        </div>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-xl border border-slate-700 bg-obsidian px-3.5 py-2 text-xs text-white"
        >
          <option value="all">All Event Types</option>
          <option value="transaction_confirmed">Confirmed Transactions</option>
          <option value="proposal_generated">Proposals Generated</option>
          <option value="proposal_blocked">Blocked by Policy</option>
          <option value="proposal_rejected">Rejected Proposals</option>
          <option value="agent_created">Agents Created</option>
        </select>
      </div>

      {/* Live Devnet Signature Verifier */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00E5FF]">
          <Search className="h-4 w-4" />
          Live Solana Devnet Signature Inspector
        </div>
        <form onSubmit={handleInspectSubmit} className="flex flex-wrap gap-3">
          <input
            type="text"
            value={sigInput}
            onChange={(e) => setSigInput(e.target.value)}
            placeholder="Paste a Solana Devnet transaction signature to inspect live RPC state..."
            className="min-w-[260px] flex-1 rounded-xl border border-slate-700 bg-void/80 px-3.5 py-2 font-mono text-xs text-white"
          />
          <button
            type="submit"
            disabled={inspecting}
            className="rounded-xl bg-[#00E5FF]/20 border border-[#00E5FF]/40 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/30"
          >
            {inspecting ? 'Querying Devnet...' : 'Verify on Devnet RPC'}
          </button>
        </form>

        {inspectionResult && (
          <div className="rounded-xl border border-slate-800 bg-void/80 p-4 font-mono text-xs space-y-1.5">
            <div className="flex items-center gap-2 text-[#14F195]">
              <ShieldCheck className="h-4 w-4" />
              <span>
                Status:{' '}
                {inspectionResult.found
                  ? inspectionResult.confirmed
                    ? 'CONFIRMED ON DEVNET'
                    : 'FOUND WITH ERROR'
                  : 'NOT FOUND ON DEVNET'}
              </span>
            </div>
            <p className="text-slate-300">Slot: {inspectionResult.slot ?? '—'}</p>
            <p className="text-slate-300">Fee: {inspectionResult.feeLamports ?? '—'} lamports</p>
            <p className="text-slate-300">
              Programs: {inspectionResult.programIds.join(', ') || '—'}
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Activity Stream */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-3.5 flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#9945FF]" />
          <h2 className="font-display text-sm font-semibold text-white">
            Recorded Events ({filteredLogs.length})
          </h2>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No activity records yet.</div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {filteredLogs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-xs"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-[#00E5FF]">
                      {entry.eventType}
                    </span>
                    {entry.agentName && (
                      <span className="font-semibold text-white">{entry.agentName}</span>
                    )}
                    <span className="text-slate-500">{formatDateTime(entry.createdAt)}</span>
                  </div>
                  <p className="text-slate-300">{entry.summary}</p>
                </div>

                {entry.txSignature && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSigInput(entry.txSignature || '');
                        inspectTx(entry.txSignature || '');
                      }}
                      className="rounded-lg border border-slate-700 px-2.5 py-1.5 font-mono text-[11px] text-slate-300 hover:border-[#00E5FF]/50"
                    >
                      RPC Verify ({shortenAddress(entry.txSignature, 4)})
                    </button>
                    {entry.explorerUrl && (
                      <a
                        href={entry.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#14F195]/40 bg-[#14F195]/10 px-2.5 py-1.5 font-semibold text-[#14F195] hover:bg-[#14F195]/20"
                      >
                        Explorer
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
