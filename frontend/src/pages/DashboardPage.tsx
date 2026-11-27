import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  PlusCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  ActionProposal,
  ActivityLogEntry,
  Agent,
  DashboardMetrics,
} from '@solagent/shared';
import { api } from '../lib/api';
import { formatRelativeTime, shortenAddress } from '../lib/format';
import { MetricCard } from '../components/MetricCard';
import { StatusBadge } from '../components/StatusBadge';

export function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [recentActivity, setRecentActivity] = useState<ActivityLogEntry[]>([]);
  const [pendingProposals, setPendingProposals] = useState<ActionProposal[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [dash, agentRes] = await Promise.all([api.getDashboard(), api.getAgents()]);
      setMetrics(dash.metrics);
      setRecentActivity(dash.recentActivity);
      setPendingProposals(dash.pendingProposals);
      setAgents(agentRes.agents);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 10_000);
    return () => clearInterval(timer);
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">SOLAGENT Control Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time telemetry across registered agents, permission guards, and Solana Devnet confirmations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/approvals"
            className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
          >
            Review Approvals ({metrics?.pendingApprovals ?? 0})
          </Link>
          <Link
            to="/agents/new"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#05070e]"
          >
            <PlusCircle className="h-4 w-4" />
            Create Agent
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Total Agents"
          value={loading ? '—' : metrics?.totalAgents ?? 0}
          hint={`${metrics?.activeAgents ?? 0} active`}
          icon={Bot}
          accent="purple"
        />
        <MetricCard
          label="Active Agents"
          value={loading ? '—' : metrics?.activeAgents ?? 0}
          icon={Activity}
          accent="cyan"
        />
        <MetricCard
          label="Pending Approvals"
          value={loading ? '—' : metrics?.pendingApprovals ?? 0}
          icon={Clock}
          accent="cyan"
        />
        <MetricCard
          label="Completed Actions"
          value={loading ? '—' : metrics?.completedActions ?? 0}
          hint="Verified on Devnet"
          icon={CheckCircle2}
          accent="green"
        />
        <MetricCard
          label="Rejected / Blocked"
          value={
            loading ? '—' : (metrics?.rejectedActions ?? 0) + (metrics?.blockedActions ?? 0)
          }
          hint={`${metrics?.blockedActions ?? 0} blocked by policy`}
          icon={metrics?.blockedActions ? ShieldAlert : XCircle}
          accent="rose"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pending Approvals + Agents */}
        <div className="space-y-6 lg:col-span-2">
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Pending Transaction Approvals
              </h2>
              <Link to="/approvals" className="text-xs text-[#00E5FF] hover:underline">
                Open Approval Center →
              </Link>
            </div>

            {pendingProposals.length === 0 ? (
              <div className="mt-4 rounded-xl border border-slate-800 bg-void/60 p-6 text-center text-sm text-slate-400">
                No proposals awaiting signature. Open an agent to assign a task.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {pendingProposals.slice(0, 5).map((proposal) => (
                  <div
                    key={proposal.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-void/60 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-[#00E5FF]">
                          {proposal.instructionType}
                        </span>
                        <StatusBadge status={proposal.status} />
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-200">{proposal.explanation}</p>
                    </div>
                    <Link
                      to="/approvals"
                      className="rounded-lg bg-[#9945FF]/25 border border-[#9945FF]/50 px-3 py-1.5 text-xs font-semibold text-purple-100 hover:bg-[#9945FF]/40"
                    >
                      Inspect & Sign
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Registered AI Agents</h2>
              <Link to="/agents" className="text-xs text-[#00E5FF] hover:underline">
                Manage All →
              </Link>
            </div>

            {agents.length === 0 ? (
              <div className="mt-4 rounded-xl border border-slate-800 bg-void/60 p-6 text-center text-sm text-slate-400">
                No agents created yet.{' '}
                <Link to="/agents/new" className="text-[#14F195] underline">
                  Create ResearchAgent
                </Link>{' '}
                to begin.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {agents.slice(0, 4).map((agent) => (
                  <Link
                    key={agent.id}
                    to={`/agents/${agent.id}`}
                    className="rounded-xl border border-slate-800 bg-void/60 p-4 transition hover:border-[#00E5FF]/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-semibold text-white">{agent.name}</span>
                      <StatusBadge status={agent.status} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{agent.purpose}</p>
                    <p className="mt-2 font-mono text-[11px] text-slate-500">
                      PDA: {shortenAddress(agent.agentPda, 6)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Blockchain Activity */}
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Recent Activity</h2>
            <Link to="/explorer" className="text-xs text-[#00E5FF] hover:underline">
              Explorer →
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">No recorded events yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {recentActivity.slice(0, 8).map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-800/80 bg-void/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#00E5FF]">{entry.eventType}</span>
                    <span className="text-slate-500">{formatRelativeTime(entry.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-slate-200">{entry.summary}</p>
                  {entry.explorerUrl && (
                    <a
                      href={entry.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[#14F195] hover:underline"
                    >
                      Solana Explorer
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
