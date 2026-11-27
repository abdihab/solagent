# SOLAGENT Deployment Guide

## 1. Compiling & Deploying the Anchor Program to Solana Devnet

Because Solana BPF/SBF (`cargo build-sbf` / `anchor test`) requires Linux/macOS or **WSL2** on Windows, run the blockchain build inside WSL2 Ubuntu or Linux:

1. **Install Prerequisites (WSL2 / Ubuntu)**:
   - Rust (`rustup`)
   - Solana / Agave CLI (`solana --version`)
   - Anchor CLI `0.30.1` (`avm install 0.30.1 && avm use 0.30.1`)

2. **Create / Fund a Devnet Deployer Keypair**:
   ```bash
   solana config set --url https://api.devnet.solana.com
   solana-keygen new -o ~/.config/solana/id.json
   solana airdrop 2
   ```

3. **Run Anchor Tests & Deploy**:
   ```bash
   cd blockchain
   npm install
   anchor test
   bash scripts/deploy-devnet.sh
   ```

4. **Update Environment Variables**:
   Copy the deployed Program ID printed by `deploy-devnet.sh` into your root `.env`:
   ```env
   SOLAGENT_PROGRAM_ID=<YOUR_DEPLOYED_PROGRAM_ID>
   VITE_SOLAGENT_PROGRAM_ID=<YOUR_DEPLOYED_PROGRAM_ID>
   ```
   Verify live deployment with:
   ```bash
   node blockchain/scripts/verify-devnet.mjs
   ```

---

## 2. Connecting PostgreSQL or Supabase

1. SOLAGENT has a provisioned Supabase project (`solagent`, ref `enssrrplugzaarxcqwzu`, region `eu-west-2`) with migration `init_solagent_schema` applied (`agents`, `permission_policies`, `action_proposals`, `activity_logs`, `system_settings`) and RLS enabled on all `public` tables.
2. Open the project **Connect** modal (`https://supabase.com/dashboard/project/enssrrplugzaarxcqwzu?showConnect=true`) and copy the **Session pooler** (or **Transaction pooler**) URI — Supavisor pooler endpoints work over IPv4 on Windows/local networks without requiring the IPv4 add-on.
3. Set `SUPABASE_DB_URL` (or `DATABASE_URL`) in `.env`:
   ```env
   SUPABASE_DB_URL=postgresql://postgres.enssrrplugzaarxcqwzu:<password>@aws-1-eu-west-2.pooler.supabase.com:5432/postgres
   ```
4. Start or restart the backend (`npm run dev --workspace=backend`); it automatically connects with TLS SSL, verifies `backend/sql/supabase.sql`, and reports `databaseProvider: "supabase"` on `/api/settings`.

---

## 3. Configuring Live AI Providers

In `.env`, configure either Google Gemini or OpenAI:
```env
AI_PROVIDER=auto
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
# Or OpenAI / OpenAI-compatible:
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4o-mini
```
Never commit `.env` or expose API keys to the frontend bundle.

---

## 4. Deploying Full-Stack SOLAGENT to Vercel

SOLAGENT includes [vercel.json](../vercel.json) and [api/index.mjs](../api/index.mjs) to host both the React/Vite SPA (`frontend/dist`) and the Express API (`/api/*`) on Vercel.

1. Push the repository to GitHub.
2. Import the GitHub repository in Vercel (`https://vercel.com/new`).
3. Leave Build & Output settings at their defaults (defined in `vercel.json`):
   - **Build Command**: `npm run build`
   - **Output Directory**: `frontend/dist`
4. Add these **Environment Variables** in Vercel Project Settings:
   - `SUPABASE_DB_URL`: your Supabase Pooler URI (`postgresql://postgres.enssrrplugzaarxcqwzu:<password>@aws-1-eu-west-2.pooler.supabase.com:6543/postgres` — use Transaction pooler `:6543` for serverless functions)
   - `SOLANA_CLUSTER`: `devnet`
   - `SOLANA_RPC_URL`: `https://api.devnet.solana.com`
   - `SOLAGENT_PROGRAM_ID`: `CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk` (or your deployed Devnet ID)
   - `VITE_SOLANA_RPC_URL`: `https://api.devnet.solana.com`
   - `VITE_SOLANA_CLUSTER`: `devnet`
   - `VITE_SOLAGENT_PROGRAM_ID`: `CR2Q7keSznRqumRwpzqJsoX1azm6Q23abCQANFodHjXk`
   - Optional AI keys: `GEMINI_API_KEY` or `OPENAI_API_KEY`
5. Deploy! Frontend calls same-origin `/api/*` automatically in production builds.
