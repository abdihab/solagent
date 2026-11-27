import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ActionProposal } from '@solagent/shared';
import { formatDateTime, formatLamportsToSol, shortenAddress } from '../lib/format';
import { StatusBadge } from './StatusBadge';

export function ProposalInspector({ proposal }: { proposal: ActionProposal }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#00E5FF]">{proposal.instructionType}</span>
            <StatusBadge status={proposal.status} />
          </div>
          <p className="mt-1 text-sm text-slate-300">Task: “{proposal.taskPrompt}”</p>
        </div>
        <div className="text-right font-mono text-xs text-slate-400">
          <div>Nonce #{proposal.nonce}</div>
          <div>Expires {formatDateTime(proposal.expiresAt)}</div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <FileCode2 className="h-4 w-4 text-[#9945FF]" />
            Transaction Payload
          </div>
          <dl className="mt-2.5 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Target Program</dt>
              <dd className="font-mono text-slate-200">{shortenAddress(proposal.targetProgram, 6)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Value</dt>
              <dd className="font-mono text-slate-200">{formatLamportsToSol(proposal.lamports)}</dd>
            </div>
            {proposal.recipientAddress && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Recipient</dt>
                <dd className="font-mono text-slate-200">
                  {shortenAddress(proposal.recipientAddress, 6)}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Proposal PDA</dt>
              <dd className="font-mono text-slate-300">{shortenAddress(proposal.proposalPda, 6)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">SHA-256 Hash</dt>
              <dd className="font-mono text-slate-400">{proposal.summaryHash.slice(0, 16)}…</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">AI Planner</dt>
              <dd className="font-mono text-[#00E5FF]">{proposal.providerUsed}</dd>
            </div>
          </dl>
          {proposal.memoText && (
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/80 p-2 font-mono text-[11px] text-[#14F195]">
              Memo: {proposal.memoText}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {proposal.permissionChecks.allowed ? (
              <ShieldCheck className="h-4 w-4 text-[#14F195]" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            )}
            Permission Engine Verification
          </div>
          <ul className="mt-2.5 space-y-1.5 text-xs">
            {proposal.permissionChecks.checks.map((chk) => (
              <li key={chk.rule} className="flex items-start gap-2">
                {chk.passed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14F195]" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                )}
                <div>
                  <span className={chk.passed ? 'text-slate-200' : 'font-medium text-rose-300'}>
                    {chk.rule}:
                  </span>{' '}
                  <span className="text-slate-400">{chk.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3.5 text-xs">
        <p className="font-semibold text-slate-200">AI Action Explanation</p>
        <p className="mt-1 text-slate-300">{proposal.explanation}</p>
        <div className="mt-2 flex items-start gap-2 text-amber-300/90">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{proposal.riskSummary}</span>
        </div>
      </div>

      {proposal.txSignature && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 px-4 py-3 text-xs">
          <div>
            <span className="font-semibold text-[#14F195]">Confirmed Solana Signature:</span>{' '}
            <span className="font-mono text-slate-200">{shortenAddress(proposal.txSignature, 10)}</span>
          </div>
          {proposal.explorerUrl && (
            <a
              href={proposal.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14F195]/20 px-3 py-1.5 font-medium text-[#14F195] transition hover:bg-[#14F195]/30"
            >
              View on Solana Explorer
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
