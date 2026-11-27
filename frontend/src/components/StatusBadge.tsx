import { AgentStatus, ProposalStatus } from '@solagent/shared';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-[#14F195]/15 text-[#14F195] border-[#14F195]/30',
  paused: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  revoked: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  pending: 'bg-[#00E5FF]/15 text-[#00E5FF] border-[#00E5FF]/35',
  approved: 'bg-[#9945FF]/20 text-purple-200 border-[#9945FF]/40',
  executed: 'bg-[#14F195]/15 text-[#14F195] border-[#14F195]/35',
  rejected: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  blocked: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  expired: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
};

export function StatusBadge({ status }: { status: AgentStatus | ProposalStatus | string }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-800 text-slate-300 border-slate-700';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
