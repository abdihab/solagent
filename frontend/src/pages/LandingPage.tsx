import { Link } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wallet,
} from 'lucide-react';
import { useSolagentRuntime } from '../context/WalletContext';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Connect Devnet Wallet',
    desc: 'Your Solana wallet owns every agent PDA. No private keys or seed phrases ever leave your browser.',
    icon: Wallet,
  },
  {
    step: '02',
    title: 'Configure Guardrails',
    desc: 'Restrict allowed Solana programs, instruction types, lamport caps, daily quotas, and expiration.',
    icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'AI Action Orchestration',
    desc: 'Give your agent a task. The AI engine translates intent into structured Solana instructions with risk context.',
    icon: Sparkles,
  },
  {
    step: '04',
    title: 'Approve, Sign & Verify',
    desc: 'Inspect decoded payload & policy checks, sign with your wallet, and verify confirmation on Solana Explorer.',
    icon: CheckCircle2,
  },
];

export function LandingPage() {
  const { connected } = useWallet();
  const { diagnostics } = useSolagentRuntime();

  return (
    <div className="min-h-screen bg-cyber-grid text-slate-100">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <img
            src="/solagent-logo.png"
            alt="SOLAGENT Logo"
            className="h-10 w-10 rounded-xl border border-[#9945FF]/40 object-cover shadow-glowPurple"
          />
          <div>
            <span className="font-display text-xl font-bold tracking-tight text-white">
              SOLAGENT
            </span>
            <span className="ml-2 rounded-full border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-2 py-0.5 font-mono text-[10px] text-[#00E5FF]">
              DEVNET
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/connect"
            className="rounded-xl border border-slate-700/80 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-[#00E5FF]/60 hover:text-white"
          >
            {connected ? 'Wallet Connected' : 'Connect Wallet'}
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] via-[#00E5FF] to-[#14F195] px-4 py-2 text-sm font-semibold text-[#05070e] shadow-glowCyan transition hover:brightness-110"
          >
            Launch Console
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 pb-20 pt-10">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-b from-[#11162a]/90 to-[#080b14]/95 p-8 sm:p-14 shadow-glowPurple">
          <div className="flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#9945FF]/40 bg-[#9945FF]/15 px-3.5 py-1 text-xs font-medium text-purple-200">
                <Terminal className="h-3.5 w-3.5 text-[#14F195]" />
                Autonomous AI Agent Infrastructure on Solana
              </div>

              <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-white sm:text-6xl">
                Intelligent Agents.{' '}
                <span className="solana-gradient-text">Verifiable Actions.</span> Powered by Solana.
              </h1>

              <p className="mt-5 text-lg leading-relaxed text-slate-300">
                Deploy policy-governed AI agents on Solana Devnet. AI interprets tasks and prepares
                structured transactions; deterministic permission policies validate every instruction;
                your wallet remains the sole signing authority.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link
                  to="/agents/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#00E5FF] px-6 py-3.5 font-display text-sm font-semibold text-[#05070e] shadow-glowCyan transition hover:brightness-110"
                >
                  <Bot className="h-4 w-4" />
                  Create Your First Agent
                </Link>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-obsidian/80 px-6 py-3.5 font-display text-sm font-semibold text-white transition hover:border-[#14F195]/60"
                >
                  Open Activity Dashboard
                </Link>
              </div>
            </div>

            <div className="hidden lg:flex shrink-0 items-center justify-center">
              <div className="relative rounded-3xl border border-[#00E5FF]/25 bg-void/70 p-4 shadow-glowCyan">
                <img
                  src="/solagent-logo.png"
                  alt="SOLAGENT Emblem"
                  className="h-44 w-44 rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>

          <div className="mt-10 grid gap-4 border-t border-slate-800/80 pt-8 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-800/80 bg-void/60 p-4">
              <p className="font-mono text-xs uppercase text-slate-400">Network State</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#14F195]">
                {diagnostics?.rpcReachable
                  ? `Devnet Live (Slot #${diagnostics.rpcSlot?.toLocaleString()})`
                  : 'Solana Devnet Ready'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800/80 bg-void/60 p-4">
              <p className="font-mono text-xs uppercase text-slate-400">Custody Model</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#00E5FF]">
                100% Non-Custodial Wallet Approval
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800/80 bg-void/60 p-4">
              <p className="font-mono text-xs uppercase text-slate-400">Smart Contract</p>
              <p className="mt-1 font-display text-lg font-semibold text-purple-300">
                Anchor PDAs + Policy Guardrails
              </p>
            </div>
          </div>
        </section>

        {/* Architecture Workflow */}
        <section className="mt-14">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                End-to-End Verifiable Agent Lifecycle
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                AI recommends and structures; deterministic guardrails enforce; Solana confirms.
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[#14F195]">
              <Lock className="h-4 w-4" />
              Zero Autonomous Signing
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="glass-panel rounded-2xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-[#00E5FF]">
                      STEP {item.step}
                    </span>
                    <Icon className="h-5 w-5 text-[#9945FF]" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
