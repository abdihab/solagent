import { Router } from 'express';
import { SolanaPubkeySchema, getProgramCatalog } from '@solagent/shared';
import { SolagentRepository } from '../db/repositories.js';
import { SolanaClient } from '../solana/devnetClient.js';

export function createActivityRouter(ctx: {
  repo: SolagentRepository;
  solana: SolanaClient;
  getSolagentProgramId: () => string;
}): Router {
  const router = Router();

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const [metrics, recentActivity, pendingProposals] = await Promise.all([
        ctx.repo.getMetrics(),
        ctx.repo.listActivity(20),
        ctx.repo.listProposals({ status: 'pending' }),
      ]);
      res.json({ metrics, recentActivity, pendingProposals });
    } catch (err) {
      next(err);
    }
  });

  router.get('/activity', async (req, res, next) => {
    try {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
      const activity = await ctx.repo.listActivity(limit);
      res.json({ activity });
    } catch (err) {
      next(err);
    }
  });

  router.get('/solana/programs', (_req, res) => {
    res.json({ programs: getProgramCatalog(ctx.getSolagentProgramId()) });
  });

  router.get('/solana/balance/:wallet', async (req, res) => {
    const parsed = SolanaPubkeySchema.safeParse(req.params.wallet);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Solana wallet address' });
      return;
    }
    try {
      const balance = await ctx.solana.getWalletBalance(parsed.data);
      res.json(balance);
    } catch (err) {
      res.status(502).json({ error: `Failed to fetch Devnet balance: ${(err as Error).message}` });
    }
  });

  router.get('/solana/inspect/:signature', async (req, res) => {
    const sig = req.params.signature.trim();
    if (sig.length < 64) {
      res.status(400).json({ error: 'Invalid Solana transaction signature' });
      return;
    }
    try {
      const inspection = await ctx.solana.inspectSignature(sig);
      res.json(inspection);
    } catch (err) {
      res.status(502).json({ error: `RPC inspection failed: ${(err as Error).message}` });
    }
  });

  return router;
}
