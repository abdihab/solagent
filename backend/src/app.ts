import express, { Express, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { AgentOrchestrator } from '@solagent/ai-engine';
import { BackendConfig, loadConfig } from './config.js';
import { DatabaseClient, createDatabaseClient } from './db/index.js';
import { SolagentRepository } from './db/repositories.js';
import { DevnetSolanaClient, SolanaClient } from './solana/devnetClient.js';
import { createAgentsRouter } from './routes/agents.js';
import { createProposalsRouter } from './routes/proposals.js';
import { createActivityRouter } from './routes/activity.js';
import { createSettingsRouter } from './routes/settings.js';

export interface AppInstance {
  app: Express;
  db: DatabaseClient;
  repo: SolagentRepository;
  solana: SolanaClient;
  close: () => Promise<void>;
}

export async function createApp(options: {
  config?: Partial<BackendConfig>;
  solanaClient?: SolanaClient;
} = {}): Promise<AppInstance> {
  const config = loadConfig(options.config);
  const db = await createDatabaseClient(config.databaseUrl, config.sqlitePath);
  const repo = new SolagentRepository(db);
  const solana = options.solanaClient ?? new DevnetSolanaClient(config.solanaRpcUrl);

  let currentProgramId = config.solagentProgramId;
  const orchestrator = new AgentOrchestrator({
    providerPreference: config.aiProvider,
    geminiApiKey: config.geminiApiKey,
    geminiModel: config.geminiModel,
    openaiApiKey: config.openaiApiKey,
    openaiBaseUrl: config.openaiBaseUrl,
    openaiModel: config.openaiModel,
  });

  const app = express();
  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.VERCEL_URL) {
    allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        if (process.env.VERCEL && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} blocked by CORS policy`));
      },
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'solagent-backend',
      cluster: config.solanaCluster,
      dbDriver: db.driver,
      dbProvider: db.provider,
    });
  });

  app.use(
    '/api/agents',
    createAgentsRouter({
      repo,
      solana,
      getSolagentProgramId: () => currentProgramId,
      cluster: config.solanaCluster,
    })
  );

  app.use(
    '/api',
    createProposalsRouter({
      repo,
      solana,
      orchestrator: () => orchestrator,
      getSolagentProgramId: () => currentProgramId,
      cluster: config.solanaCluster,
    })
  );

  app.use(
    '/api',
    createActivityRouter({
      repo,
      solana,
      getSolagentProgramId: () => currentProgramId,
    })
  );

  app.use(
    '/api',
    createSettingsRouter({
      db,
      solana,
      orchestrator: () => orchestrator,
      cluster: config.solanaCluster,
      getSolagentProgramId: () => currentProgramId,
      setSolagentProgramId: (id: string) => {
        currentProgramId = id;
      },
    })
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return {
    app,
    db,
    repo,
    solana,
    close: () => db.close(),
  };
}
