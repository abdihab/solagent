import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import {
  Activity,
  Bot,
  CheckSquare,
  Cpu,
  LayoutDashboard,
  Menu,
  PlusCircle,
  Settings,
  Shield,
  Wallet,
  X,
} from 'lucide-react';
import { useSolagentRuntime } from '../context/WalletContext';
import { shortenAddress } from '../lib/format';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/agents/new', label: 'Create Agent', icon: PlusCircle },
  { to: '/agents', label: 'Agent Management', icon: Bot },
  { to: '/permissions', label: 'Permissions', icon: Shield },
  { to: '/approvals', label: 'Approval Center', icon: CheckSquare },
  { to: '/explorer', label: 'Activity Explorer', icon: Activity },
  { to: '/connect', label: 'Connect Wallet', icon: Wallet },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { publicKey, connected } = useWallet();
  const { diagnostics, walletBalanceSol } = useSolagentRuntime();

  return (
    <div className="min-h-screen bg-cyber-grid text-slate-100 flex">
      {/* Desktop & Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-800/80 bg-[#080b14]/95 backdrop-blur-xl transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#9945FF] via-[#00E5FF] to-[#14F195] text-[#05070e] shadow-glowPurple">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                SOLAGENT
              </span>
              <span className="block font-mono text-[10px] uppercase tracking-widest text-[#00E5FF]">
                Devnet Infra
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/agents'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'border border-[#9945FF]/40 bg-gradient-to-r from-[#9945FF]/20 to-[#00E5FF]/10 text-white shadow-glowPurple'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                  }`
                }
              >
                <Icon className="h-4 w-4 text-[#00E5FF]" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto p-4">
          <div className="rounded-xl border border-slate-800 bg-void/70 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Solana RPC</span>
              <span
                className={`inline-flex items-center gap-1 font-mono ${
                  diagnostics?.rpcReachable ? 'text-[#14F195]' : 'text-amber-300'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {diagnostics?.rpcReachable ? 'Devnet Live' : 'Checking'}
              </span>
            </div>
            {diagnostics?.rpcSlot && (
              <p className="mt-1 font-mono text-[11px] text-slate-400">
                Slot #{diagnostics.rpcSlot.toLocaleString()}
              </p>
            )}
            <p className="mt-2 font-mono text-[11px] text-slate-400">
              AI: {diagnostics?.activeAiProvider || 'loading'}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#070912]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-3 py-1 font-mono text-xs text-[#14F195]">
              <span className="h-2 w-2 rounded-full bg-[#14F195] animate-pulse" />
              SOLANA DEVNET
            </div>
          </div>

          <div className="flex items-center gap-3">
            {connected && publicKey && (
              <div className="hidden md:flex items-center gap-2 rounded-xl border border-slate-800 bg-obsidian/90 px-3 py-1.5 font-mono text-xs">
                <span className="text-slate-400">{shortenAddress(publicKey.toBase58(), 4)}</span>
                {walletBalanceSol !== null && (
                  <span className="text-[#14F195] font-semibold">
                    {walletBalanceSol.toFixed(3)} SOL
                  </span>
                )}
              </div>
            )}
            <WalletMultiButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
