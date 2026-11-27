import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { Bot, Pause, Play, PlusCircle, Shield, Trash2 } from 'lucide-react';
import { Agent, AgentStatus } from '@solagent/shared';
import { api } from '../lib/api';
import { formatDateTime, shortenAddress } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';

export function AgentManagementPage() {
  const { publicKey } = useWallet();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [onlyMine, setOnlyMine] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const ownerFilter = onlyMine && publicKey ? publicKey.toBase58() : undefined;
      const res = await api.getAgents(ownerFilter);
      setAgents(res.agents);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [onlyMine, publicKey]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const handleStatusChange = async (agent: Agent, nextStatus: AgentStatus) => {
    try {
      await api.updateAgent(agent.id, { status: nextStatus });
      await loadAgents();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (agent: Agent) => {
    try {
      await api.deleteAgent(agent.id);
      await loadAgents();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Agent Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Monitor, pause, revoke, or inspect registered Solana AI agents.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {publicKey && (
            <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-obsidian px-3 py-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => setOnlyMine(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              Only My Wallet
            </label>
          )}
          <Link
            to="/agents/new"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#05070e]"
          >
            <PlusCircle className="h-4 w-4" />
            New Agent
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
          Loading registered agents...
        </div>
      ) : agents.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
          <Bot className="mx-auto h-10 w-10 text-[#9945FF]" />
          <p className="text-sm text-slate-300">No AI agents registered yet.</p>
          <Link
            to="/agents/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#9945FF]/25 border border-[#9945FF]/50 px-4 py-2 text-xs font-semibold text-purple-100"
          >
            Create First Agent
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <div key={agent.id} className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Link
                      to={`/agents/${agent.id}`}
                      className="font-display text-lg font-semibold text-white hover:text-[#00E5FF]"
                    >
                      {agent.name}
                    </Link>
                    <StatusBadge status={agent.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{agent.purpose}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-void/60 p-3 font-mono text-[11px]">
                <div>
                  <span className="text-slate-500">Owner:</span>{' '}
                  <span className="text-slate-200">{shortenAddress(agent.ownerWallet, 5)}</span>
                </div>
                <div>
                  <span className="text-slate-500">Agent PDA:</span>{' '}
                  <span className="text-slate-200">{shortenAddress(agent.agentPda, 5)}</span>
                </div>
                <div>
                  <span className="text-slate-500">Daily Quota:</span>{' '}
                  <span className="text-[#14F195]">
                    {agent.permissions?.dailyTxCount ?? 0}/{agent.permissions?.maxDailyTxs ?? 0}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Created:</span>{' '}
                  <span className="text-slate-300">{formatDateTime(agent.createdAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/agents/${agent.id}`}
                    className="rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/25"
                  >
                    Open Workspace
                  </Link>
                  <Link
                    to={`/agents/${agent.id}/permissions`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Permissions
                  </Link>
                </div>

                <div className="flex items-center gap-1.5">
                  {agent.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(agent, 'paused')}
                      title="Pause Agent"
                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-300 hover:bg-amber-500/20"
                    >
                      <Pause className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(agent, 'active')}
                      title="Resume Agent"
                      className="rounded-lg border border-[#14F195]/30 bg-[#14F195]/10 p-2 text-[#14F195] hover:bg-[#14F195]/20"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(agent)}
                    title="Delete Agent"
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
