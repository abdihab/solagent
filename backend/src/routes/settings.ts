import { Router } from 'express';
import { z } from 'zod';
import { SolanaPubkeySchema, SystemDiagnostics } from '@solagent/shared';
import { AgentOrchestrator } from '@solagent/ai-engine';
import { DatabaseClient } from '../db/index.js';
import { DevnetSolanaClient, SolanaClient } from '../solana/devnetClient.js';

const UpdateSettingsSchema = z.object({
  solanaRpcUrl: z.string().url().optional(),
  solagentProgramId: SolanaPubkeySchema.optional(),
});

export function createSettingsRouter(ctx: {
  db: DatabaseClient;
  solana: SolanaClient;
  orchestrator: () => AgentOrchestrator;
  cluster: 'devnet' | 'mainnet-beta' | 'testnet';
  getSolagentProgramId: () => string;
  setSolagentProgramId: (id: string) => void;
}): Router {
  const router = Router();

  router.get('/settings', async (_req, res, next) => {
    try {
      const programId = ctx.getSolagentProgramId();
      const [network, aiDiag] = await Promise.all([
        ctx.solana.getNetworkStatus(programId),
        Promise.resolve(ctx.orchestrator().getDiagnostics()),
      ]);

      const diagnostics: SystemDiagnostics = {
        cluster: ctx.cluster,
        rpcUrl: ctx.solana.rpcUrl,
        rpcReachable: network.rpcReachable,
        rpcSlot: network.slot,
        solagentProgramId: programId,
        anchorProgramDeployed: network.anchorProgramDeployed,
        databaseDriver: ctx.db.driver,
        databaseProvider: ctx.db.provider,
        aiConfigured: aiDiag.aiConfigured,
        activeAiProvider: aiDiag.activeAiProvider,
        activeAiModel: aiDiag.activeAiModel,
      };

      res.json({ diagnostics });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/settings', async (req, res) => {
    const parsed = UpdateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings payload', details: parsed.error.flatten() });
      return;
    }

    if (parsed.data.solanaRpcUrl && ctx.solana instanceof DevnetSolanaClient) {
      ctx.solana.setRpcUrl(parsed.data.solanaRpcUrl);
    }
    if (parsed.data.solagentProgramId) {
      ctx.setSolagentProgramId(parsed.data.solagentProgramId);
    }

    const programId = ctx.getSolagentProgramId();
    const network = await ctx.solana.getNetworkStatus(programId);
    const aiDiag = ctx.orchestrator().getDiagnostics();

    res.json({
      diagnostics: {
        cluster: ctx.cluster,
        rpcUrl: ctx.solana.rpcUrl,
        rpcReachable: network.rpcReachable,
        rpcSlot: network.slot,
        solagentProgramId: programId,
        anchorProgramDeployed: network.anchorProgramDeployed,
        databaseDriver: ctx.db.driver,
        databaseProvider: ctx.db.provider,
        aiConfigured: aiDiag.aiConfigured,
        activeAiProvider: aiDiag.activeAiProvider,
        activeAiModel: aiDiag.activeAiModel,
      },
    });
  });

  return router;
}
