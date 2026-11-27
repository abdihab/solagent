import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SOLAGENT_PROGRAM_ID } from '@solagent/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export interface BackendConfig {
  port: number;
  corsOrigin: string;
  databaseUrl: string;
  sqlitePath: string;
  solanaCluster: 'devnet' | 'mainnet-beta' | 'testnet';
  solanaRpcUrl: string;
  solagentProgramId: string;
  aiProvider: 'auto' | 'gemini' | 'openai' | 'heuristic';
  geminiApiKey?: string;
  geminiModel: string;
  openaiApiKey?: string;
  openaiBaseUrl: string;
  openaiModel: string;
}

export function loadConfig(overrides: Partial<BackendConfig> = {}): BackendConfig {
  const clusterEnv = process.env.SOLANA_CLUSTER;
  const solanaCluster =
    clusterEnv === 'mainnet-beta' || clusterEnv === 'testnet' ? clusterEnv : 'devnet';

  const aiPref = process.env.AI_PROVIDER;
  const aiProvider =
    aiPref === 'gemini' || aiPref === 'openai' || aiPref === 'heuristic' ? aiPref : 'auto';

  const defaultSqlitePath = process.env.VERCEL
    ? '/tmp/solagent.db'
    : path.resolve(__dirname, '../../data/solagent.db');

  return {
    port: Number(process.env.PORT || 4000),
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    databaseUrl: process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || '',
    sqlitePath: process.env.SQLITE_PATH || defaultSqlitePath,
    solanaCluster,
    solanaRpcUrl: process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com',
    solagentProgramId: process.env.SOLAGENT_PROGRAM_ID || DEFAULT_SOLAGENT_PROGRAM_ID,
    aiProvider,
    geminiApiKey: process.env.GEMINI_API_KEY || undefined,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    openaiApiKey: process.env.OPENAI_API_KEY || undefined,
    openaiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    ...overrides,
  };
}
