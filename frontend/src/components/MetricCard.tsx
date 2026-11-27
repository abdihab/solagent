import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  accent?: 'purple' | 'cyan' | 'green' | 'rose';
}

const ACCENT_MAP = {
  purple: 'text-[#9945FF] bg-[#9945FF]/15 border-[#9945FF]/30',
  cyan: 'text-[#00E5FF] bg-[#00E5FF]/15 border-[#00E5FF]/30',
  green: 'text-[#14F195] bg-[#14F195]/15 border-[#14F195]/30',
  rose: 'text-rose-400 bg-rose-500/15 border-rose-500/30',
};

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'cyan',
}: MetricCardProps) {
  return (
    <div className="glass-panel rounded-2xl p-5 transition hover:border-slate-600/50">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 font-display text-3xl font-bold text-white">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>
        <div className={`rounded-xl border p-2.5 ${ACCENT_MAP[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
