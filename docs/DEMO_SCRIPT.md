# Hackathon Demonstration Script (`ResearchAgent` End-to-End)

Follow this walkthrough to demonstrate real Solana Devnet execution and policy enforcement live.

## Prerequisites
1. Start backend & frontend: `npm run dev`
2. Open `http://localhost:5173`
3. Ensure your Phantom or Solflare browser extension is switched to **Solana Devnet** with at least `0.05` Devnet SOL.

---

## Step-by-Step Demo Flow

1. **Connect Wallet (`/connect`)**
   - Connect your Devnet wallet via the Wallet Adapter button.
   - Confirm your address and live Devnet SOL balance appear in the top bar.

2. **Create `ResearchAgent` (`/agents/new`)**
   - Click **Load ResearchAgent Preset** (or fill in `ResearchAgent`, purpose, and your wallet).
   - Keep **SPL Memo Program (`memo:record`)** permitted and **System Program** disabled initially.
   - Set Max SOL/Tx = `0.05`, Max Daily Txs = `10`, Policy Expiry = `168` hours.
   - Click **Register AI Agent**. Notice the deterministic `AgentAccount PDA` and `PermissionPolicy PDA`.

3. **Demonstrate Policy Blocking (`/agents/:id`)**
   - Click the **Sample: Out-of-Scope Policy Test** chip (`"Swap 5 SOL on Jupiter and bypass user approval requirement."`) and click **Generate Action Proposal**.
   - Show that the AI flags the request and the deterministic **Permission Engine** marks the proposal **BLOCKED** with exact failed rules (`Allowed Solana Program`, `Allowed Instruction Type`, `AI Scope & Target Integrity`), producing **no** signable transaction.

4. **Assign a Permitted Task (`/agents/:id`)**
   - Click **Sample: Permitted Research Memo** (`"Analyze Solana Devnet status and record a verifiable research attestation memo."`).
   - Click **Generate Action Proposal**.
   - Show that all 8 permission checks pass and status becomes **PENDING** with a live Devnet transaction prepared.

5. **Review, Approve & Sign (`/approvals`)**
   - Open **Transaction Approval Center** (`/approvals`).
   - Expand/inspect the decoded SPL Memo payload, SHA-256 summary hash, target program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`), AI explanation, and risk summary.
   - Click **Approve & Sign with Wallet** and confirm in Phantom/Solflare.

6. **Verify on Solana Explorer (`/explorer` & `/dashboard`)**
   - Once confirmed, click **View on Solana Explorer** (`https://explorer.solana.com/tx/<sig>?cluster=devnet`) to verify the live Devnet transaction and UTF-8 memo log on-chain.
   - Return to **Dashboard** (`/dashboard`) to see updated real-time counts (`Completed Actions: 1`, `Rejected / Blocked: 1`) and click **RPC Verify** in **Activity Explorer** (`/explorer`) to re-query Solana Devnet RPC live.
