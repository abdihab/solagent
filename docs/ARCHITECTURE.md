# SOLAGENT Architecture & Component Reference

## 1. End-to-End Execution Pipeline

1. **Wallet Authentication (`frontend/src/context/WalletContext.tsx`)**: User connects a Solana Devnet wallet (Phantom, Solflare, or Wallet Standard) via `@solana/wallet-adapter-react`.
2. **Agent Registration (`backend/src/routes/agents.ts`, `shared/src/pda.ts`)**: Backend stores the agent metadata and derives deterministic PDAs matching the Anchor program seeds.
3. **Permission Policy Configuration (`backend/src/routes/agents.ts`, `frontend/src/pages/PermissionsPage.tsx`)**: User sets allowed programs, allowed instruction types, `maxLamportsPerTx`, `maxDailyTxs`, `expiresAt`, and locked `requireUserApproval = true`.
4. **AI Task Interpretation (`ai-engine/src/orchestrator.ts`)**: User submits a task prompt. The orchestrator calls the configured LLM with strict function schemas (`propose_memo_attestation`, `propose_sol_transfer`, `propose_anchor_registry_action`, `flag_out_of_scope_request`).
5. **Deterministic Permission Validation (`ai-engine/src/permissionEngine.ts`)**: Evaluates 8 deterministic security checks against the agent's live state and policy. Violations result in `status = 'blocked'` with no unsigned transaction produced.
6. **Unsigned Transaction Assembly (`backend/src/solana/txBuilder.ts`)**: For approved proposals, backend fetches a live Devnet blockhash and serializes an unsigned Solana `Transaction` (`base64`) plus its SHA-256 `summaryHash`.
7. **Human-in-the-Loop Signing (`frontend/src/pages/ApprovalsPage.tsx`)**: User inspects decoded instructions, risk summary, and rule checks, clicks **Approve & Sign**, and authorizes in their wallet extension.
8. **Independent Devnet Verification (`backend/src/solana/devnetClient.ts`)**: Backend verifies via Solana Devnet RPC (`getTransaction`) that the transaction succeeded (`meta.err === null`), was signed by `agent.ownerWallet`, executed `proposal.targetProgram`, and has not been replayed before marking `status = 'executed'`.

---

## 2. Solana Anchor Smart Contract & PDA Layout (`blockchain/programs/solagent`)

Program ID (configurable via `SOLAGENT_PROGRAM_ID`):
`CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk`

| PDA Account | Seeds | Purpose |
| --- | --- | --- |
| `AgentAccount` | `["agent", owner, agent_id]` | Stores owner authority, metadata, lifecycle status (`Active`/`Paused`/`Revoked`), monotonic `nonce`, and counters. |
| `PermissionPolicy` | `["permission", agent_pda]` | Enforces `allowed_programs`, `allowed_instructions`, `max_lamports_per_tx`, `max_daily_txs`, rolling 24h counter, `expires_at`, and `require_user_approval`. |
| `ActionProposal` | `["proposal", agent_pda, nonce_le]` | Anchors `target_program`, `instruction_type`, `lamports`, SHA-256 `summary_hash`, expiration, and lifecycle state. |
| `ExecutionRecord` | `["execution", proposal_pda]` | Immutable proof of execution tied to a single approved proposal PDA. |

---

## 3. Security Controls

- **Zero Custody**: Private keys and seed phrases are never requested, transmitted, or stored anywhere.
- **No AI Signing Bypass**: `UpdatePermissionsSchema` (`zod`) and Anchor `configure_permissions` both enforce `requireUserApproval === true`.
- **Replay Protection**:
  - On-chain: `ActionProposal` requires `nonce == agent.nonce` and increments `agent.nonce`; `ExecutionRecord` requires `proposal.status == Approved` and transitions it to `Executed`.
  - Off-chain: `action_proposals.tx_signature` has a `UNIQUE` index and `confirm` explicitly checks `findProposalBySignature` before RPC verification.
- **Expiration Enforcement**: Both policies and proposals validate expiration timestamps prior to approval and execution.
- **Live Re-Validation**: Approval re-runs `evaluatePermissions` against the live policy right before building the fresh Devnet transaction.

---

## 4. Dual Database Architecture (`backend/src/db/index.ts`)

- **Local Mode (`SQLite`)**: Uses Node.js built-in `node:sqlite` (`DatabaseSync`) with `backend/sql/schema.sqlite.sql`. Zero external DB required.
- **Production Mode (`PostgreSQL / Supabase`)**: Automatically activates `pg.Pool` when `DATABASE_URL=postgresql://...` is set, initializing `backend/sql/schema.postgres.sql`.
