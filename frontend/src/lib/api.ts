import {
  ActionProposal,
  ActivityLogEntry,
  Agent,
  AgentStatus,
  DashboardMetrics,
  PermissionPolicy,
  ProgramDescriptor,
  SystemDiagnostics,
} from '@solagent/shared';

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:4000/api');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reasons = Array.isArray(payload.reasons) ? ` (${payload.reasons.join('; ')})` : '';
    throw new Error((payload.error || `Request failed (${response.status})`) + reasons);
  }
  return payload as T;
}

export const api = {
  getDashboard: () =>
    request<{
      metrics: DashboardMetrics;
      recentActivity: ActivityLogEntry[];
      pendingProposals: ActionProposal[];
    }>('/dashboard'),

  getAgents: (ownerWallet?: string) =>
    request<{ agents: Agent[] }>(
      ownerWallet ? `/agents?ownerWallet=${encodeURIComponent(ownerWallet)}` : '/agents'
    ),

  getAgent: (id: string) => request<{ agent: Agent }>(`/agents/${id}`),

  createAgent: (body: {
    name: string;
    purpose: string;
    behaviorPrompt?: string;
    ownerWallet: string;
    initialPermissions?: {
      allowedPrograms: string[];
      allowedInstructions: string[];
      maxLamportsPerTx: number;
      maxDailyTxs: number;
      expiresAt: string | null;
      requireUserApproval: true;
    };
  }) => request<{ agent: Agent }>('/agents', { method: 'POST', body: JSON.stringify(body) }),

  updateAgent: (
    id: string,
    body: { name?: string; purpose?: string; behaviorPrompt?: string; status?: AgentStatus }
  ) => request<{ agent: Agent }>(`/agents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  deleteAgent: (id: string) =>
    request<{ deleted: boolean }>(`/agents/${id}`, { method: 'DELETE' }),

  prepareOnChainRegister: (id: string) =>
    request<{ unsignedTxBase64: string; recentBlockhash: string }>(
      `/agents/${id}/prepare-onchain-register`,
      { method: 'POST', body: '{}' }
    ),

  confirmOnChainRegister: (id: string, signature: string, ownerWallet: string) =>
    request<{ agent: Agent; explorerUrl: string }>(`/agents/${id}/confirm-onchain-register`, {
      method: 'POST',
      body: JSON.stringify({ signature, ownerWallet }),
    }),

  updatePermissions: (
    agentId: string,
    body: {
      allowedPrograms: string[];
      allowedInstructions: string[];
      maxLamportsPerTx: number;
      maxDailyTxs: number;
      expiresAt: string | null;
      requireUserApproval: true;
    }
  ) =>
    request<{ permissions: PermissionPolicy }>(`/agents/${agentId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  prepareOnChainPermissionSync: (agentId: string) =>
    request<{ unsignedTxBase64: string; recentBlockhash: string }>(
      `/agents/${agentId}/permissions/prepare-onchain-sync`,
      { method: 'POST', body: '{}' }
    ),

  confirmOnChainPermissionSync: (agentId: string, signature: string, ownerWallet: string) =>
    request<{ agent: Agent; explorerUrl: string }>(
      `/agents/${agentId}/permissions/confirm-onchain-sync`,
      {
        method: 'POST',
        body: JSON.stringify({ signature, ownerWallet }),
      }
    ),

  getProposals: (filter?: { agentId?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filter?.agentId) params.set('agentId', filter.agentId);
    if (filter?.status) params.set('status', filter.status);
    const qs = params.toString();
    return request<{ proposals: ActionProposal[] }>(`/proposals${qs ? `?${qs}` : ''}`);
  },

  createProposal: (
    agentId: string,
    body: {
      taskPrompt: string;
      executionMode: 'devnet_native' | 'anchor_registry';
      expiresInMinutes: number;
    }
  ) =>
    request<{ proposal: ActionProposal }>(`/agents/${agentId}/proposals`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  approveProposal: (id: string, ownerWallet: string) =>
    request<{
      proposal: ActionProposal;
      unsignedTxBase64: string;
      recentBlockhash: string;
    }>(`/proposals/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ ownerWallet }),
    }),

  rejectProposal: (id: string, ownerWallet: string, reason?: string) =>
    request<{ proposal: ActionProposal }>(`/proposals/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ ownerWallet, reason }),
    }),

  confirmExecution: (id: string, signature: string, ownerWallet: string) =>
    request<{
      proposal: ActionProposal;
      verification: { confirmed: boolean; slot: number; feeLamports: number };
      explorerUrl: string;
    }>(`/proposals/${id}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ signature, ownerWallet }),
    }),

  getActivity: (limit = 100) =>
    request<{ activity: ActivityLogEntry[] }>(`/activity?limit=${limit}`),

  getPrograms: () => request<{ programs: ProgramDescriptor[] }>('/solana/programs'),

  getWalletBalance: (wallet: string) =>
    request<{ lamports: number; sol: number }>(`/solana/balance/${wallet}`),

  inspectSignature: (signature: string) =>
    request<{
      found: boolean;
      confirmed: boolean;
      err: unknown;
      slot: number | null;
      blockTime: number | null;
      feeLamports: number | null;
      programIds: string[];
    }>(`/solana/inspect/${encodeURIComponent(signature)}`),

  getSettings: () => request<{ diagnostics: SystemDiagnostics }>('/settings'),

  updateSettings: (body: { solanaRpcUrl?: string; solagentProgramId?: string }) =>
    request<{ diagnostics: SystemDiagnostics }>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
};
