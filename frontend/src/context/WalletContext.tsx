import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import '@solana/wallet-adapter-react-ui/styles.css';
import { SystemDiagnostics } from '@solagent/shared';
import { api } from '../lib/api';

interface SolagentRuntimeContextValue {
  diagnostics: SystemDiagnostics | null;
  walletBalanceSol: number | null;
  refreshDiagnostics: () => Promise<void>;
  refreshBalance: () => Promise<void>;
}

const SolagentRuntimeContext = createContext<SolagentRuntimeContextValue>({
  diagnostics: null,
  walletBalanceSol: null,
  refreshDiagnostics: async () => {},
  refreshBalance: async () => {},
});

function RuntimeStateManager({ children }: { children: React.ReactNode }) {
  const { publicKey, connected } = useWallet();
  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(null);
  const [walletBalanceSol, setWalletBalanceSol] = useState<number | null>(null);

  const refreshDiagnostics = useCallback(async () => {
    try {
      const res = await api.getSettings();
      setDiagnostics(res.diagnostics);
    } catch {
      // Backend might still be starting
    }
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!connected || !publicKey) {
      setWalletBalanceSol(null);
      return;
    }
    try {
      const res = await api.getWalletBalance(publicKey.toBase58());
      setWalletBalanceSol(res.sol);
    } catch {
      setWalletBalanceSol(null);
    }
  }, [connected, publicKey]);

  useEffect(() => {
    refreshDiagnostics();
    const timer = setInterval(refreshDiagnostics, 20_000);
    return () => clearInterval(timer);
  }, [refreshDiagnostics]);

  useEffect(() => {
    refreshBalance();
  }, [refreshBalance]);

  return (
    <SolagentRuntimeContext.Provider
      value={{ diagnostics, walletBalanceSol, refreshDiagnostics, refreshBalance }}
    >
      {children}
    </SolagentRuntimeContext.Provider>
  );
}

export function useSolagentRuntime() {
  return useContext(SolagentRuntimeContext);
}

export function SolagentWalletProvider({ children }: { children: React.ReactNode }) {
  const endpoint =
    (import.meta.env.VITE_SOLANA_RPC_URL as string | undefined) || 'https://api.devnet.solana.com';

  const wallets = useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <RuntimeStateManager>{children}</RuntimeStateManager>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
