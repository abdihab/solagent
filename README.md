<p align="center">
  <img src="frontend/public/solagent-logo.png" alt="SOLAGENT Logo" width="128" />
</p>

# SOLAGENT — Autonomous AI Agent Infrastructure on Solana

**Intelligent Agents. Verifiable Actions. Powered by Solana.**

SOLAGENT is a decentralized AI agent orchestration and permission-guardrail platform built for **Solana Devnet**. Users can create custom AI agents, assign natural-language tasks, enforce strict on-chain and off-chain permission boundaries, inspect AI-proposed transactions, and authorize execution strictly through their non-custodial Solana wallet.

> **Core Security Principle:** AI interprets tasks, prepares structured action proposals, and explains risks. **AI never holds private keys and never independently authorizes or signs transactions.**

---

## Key Features

- **Custom AI Agent Creation & PDA Management**: Register AI agents bound to your wallet via deterministic Program Derived Addresses (`["agent", owner, agent_id]`).
- **Configurable Permission Policies**: Enforce allowed Solana programs, allowed instruction types, per-transaction SOL/lamport limits, daily transaction quotas, expiration timestamps, and mandatory user approval (`requireUserApproval = true`).
- **AI Agent Orchestration Engine (`ai-engine/`)**: Multi-provider structured tool-calling adapter supporting **Google Gemini**, **OpenAI** (and OpenAI-compatible APIs), plus a transparent deterministic local parser when no external LLM key is configured.
- **Deterministic Permission Engine**: Independently validates every AI-proposed action against all 8 policy & security rules before any unsigned transaction is prepared.
- **Rust & Anchor Smart Contract (`blockchain/`)**: Full Anchor program managing `AgentAccount`, `PermissionPolicy`, `ActionProposal`, and `ExecutionRecord` PDAs with sequential nonces, replay guards, and on-chain policy validation.
- **Transaction Approval Center & Explorer**: Inspect decoded instructions, SHA-256 summary hashes, and policy checks; sign with Phantom/Solflare on Solana Devnet; verify finality via live Devnet RPC and inspect on Solana Explorer.

---

## Repository Structure

```text
SOLAGENT/
├── shared/                 # Shared TypeScript types, Zod schemas, Solana program catalog, PDA helpers
├── blockchain/             # Rust + Anchor smart contract, IDL, Mocha tests, Devnet deploy scripts
├── ai-engine/              # Multi-provider LLM tool-calling service & deterministic Permission Engine
├── backend/                # Express.js REST API, SQLite/PostgreSQL adapter, Devnet RPC client & TxBuilder
├── frontend/               # React + Vite + Tailwind + Solana Wallet Adapter (10 interactive pages)
└── docs/                   # Architecture, Devnet/Supabase deployment, and hackathon demo guide
```

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js** `>= 22` (verified on `v26.13.0`) and **npm**
- Optional: **Rust**, **Solana CLI**, and **Anchor CLI `0.30.1`** (via WSL2/Linux) to compile and deploy the custom Anchor contract to Devnet
- Optional: **PostgreSQL / Supabase** (`DATABASE_URL`) and **Gemini / OpenAI API key**

### 1. Configure Environment
```bash
cp .env.example .env
```
Out of the box:
- Leaving `DATABASE_URL` empty uses zero-config persistent local SQLite (`backend/data/solagent.db`) via Node's built-in `node:sqlite`.
- Set `GEMINI_API_KEY` or `OPENAI_API_KEY` to enable live LLM function calling. Without an API key, SOLAGENT transparently activates its deterministic local parser (`heuristic:deterministic-v1`).

### 2. Install & Build
```bash
npm install
npm run build
```

### 3. Run Tests
```bash
npm test
```

### 4. Start Backend & Frontend
```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000/api`

---

## Documentation

- [System Architecture & Security Model](docs/ARCHITECTURE.md)
- [Devnet Anchor & Supabase Deployment Guide](docs/DEPLOYMENT.md)
- [Hackathon Live Demo Script (`ResearchAgent`)](docs/DEMO_SCRIPT.md)
