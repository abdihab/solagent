import crypto from 'node:crypto';
import { Router } from 'express';
import {
  ConfirmExecutionSchema,
  CreateAgentSchema,
  SOLANA_MEMO_PROGRAM_ID,
  UpdateAgentSchema,
  UpdatePermissionsSchema,
  deriveAllAgentPdas,
  getSolanaExplorerTxUrl,
} from '@solagent/shared';
import { SolagentRepository } from '../db/repositories.js';
import { SolanaClient } from '../solana/devnetClient.js';
import { buildAnchorSyncTransaction } from '../solana/txBuilder.js';

function slugifyAgentName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 22);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'agent'}-${suffix}`.slice(0, 32);
}

export interface RouteContext {
  repo: SolagentRepository;
  solana: SolanaClient;
  getSolagentProgramId: () => string;
  cluster: 'devnet' | 'mainnet-beta' | 'testnet';
}

export function createAgentsRouter(ctx: RouteContext): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const ownerWallet =
        typeof req.query.ownerWallet === 'string' && req.query.ownerWallet.trim()
          ? req.query.ownerWallet.trim()
          : undefined;
      const agents = await ctx.repo.listAgents(ownerWallet);
      res.json({ agents });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const parsed = CreateAgentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid agent payload', details: parsed.error.flatten() });
        return;
      }

      const data = parsed.data;
      const agentId = crypto.randomUUID();
      const agentSlug = slugifyAgentName(data.name);
      const pdas = deriveAllAgentPdas(data.ownerWallet, agentSlug, ctx.getSolagentProgramId());

      const defaultExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const perms = data.initialPermissions;

      const agent = await ctx.repo.createAgent({
        id: agentId,
        agentSlug,
        name: data.name,
        purpose: data.purpose,
        behaviorPrompt:
          data.behaviorPrompt ||
          `Operate safely within configured Solana permissions. Explain every proposed transaction clearly and never attempt unauthorized instructions.`,
        ownerWallet: data.ownerWallet,
        agentPda: pdas.agentPda,
        permissionId: crypto.randomUUID(),
        permissionPda: pdas.permissionPda,
        allowedPrograms: perms?.allowedPrograms ?? [SOLANA_MEMO_PROGRAM_ID],
        allowedInstructions: perms?.allowedInstructions ?? ['memo:record'],
        maxLamportsPerTx: perms?.maxLamportsPerTx ?? 50_000_000,
        maxDailyTxs: perms?.maxDailyTxs ?? 10,
        expiresAt: perms?.expiresAt === undefined ? defaultExpires : perms.expiresAt,
      });

      res.status(201).json({ agent });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const agent = await ctx.repo.getAgentById(req.params.id);
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      res.json({ agent });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const parsed = UpdateAgentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
        return;
      }
      const agent = await ctx.repo.updateAgent(req.params.id, parsed.data);
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      res.json({ agent });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const deleted = await ctx.repo.deleteAgent(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id/permissions', async (req, res, next) => {
    try {
      const parsed = UpdatePermissionsSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid permission policy', details: parsed.error.flatten() });
        return;
      }

      const policy = await ctx.repo.updatePermissions(req.params.id, parsed.data);
      if (!policy) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      res.json({ permissions: policy });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/prepare-onchain-register', async (req, res, next) => {
    try {
      const agent = await ctx.repo.getAgentById(req.params.id);
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }

      const built = await buildAnchorSyncTransaction({
        solana: ctx.solana,
        agent,
        kind: 'register_agent',
        solagentProgramId: ctx.getSolagentProgramId(),
      });
      res.json(built);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/confirm-onchain-register', async (req, res, next) => {
    try {
      const parsed = ConfirmExecutionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid confirmation payload', details: parsed.error.flatten() });
        return;
      }

      const agent = await ctx.repo.getAgentById(req.params.id);
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      if (parsed.data.ownerWallet !== agent.ownerWallet) {
        res.status(403).json({ error: 'Only the agent owner wallet can confirm on-chain registration.' });
        return;
      }

      await ctx.solana.verifyConfirmedTransaction({
        signature: parsed.data.signature,
        expectedSigner: agent.ownerWallet,
        expectedProgramId: ctx.getSolagentProgramId(),
      });

      const explorerUrl = getSolanaExplorerTxUrl(parsed.data.signature, ctx.cluster);
      await ctx.repo.markAgentOnChainRegistered(agent.id, parsed.data.signature, explorerUrl);
      const updated = await ctx.repo.getAgentById(agent.id);
      res.json({ agent: updated, explorerUrl });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/permissions/prepare-onchain-sync', async (req, res) => {
    try {
      const agent = await ctx.repo.getAgentById(req.params.id);
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }

      const built = await buildAnchorSyncTransaction({
        solana: ctx.solana,
        agent,
        kind: 'configure_permissions',
        solagentProgramId: ctx.getSolagentProgramId(),
      });
      res.json(built);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/:id/permissions/confirm-onchain-sync', async (req, res, next) => {
    try {
      const parsed = ConfirmExecutionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid confirmation payload', details: parsed.error.flatten() });
        return;
      }

      const agent = await ctx.repo.getAgentById(req.params.id);
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      if (parsed.data.ownerWallet !== agent.ownerWallet) {
        res.status(403).json({ error: 'Only the agent owner wallet can confirm permission sync.' });
        return;
      }

      await ctx.solana.verifyConfirmedTransaction({
        signature: parsed.data.signature,
        expectedSigner: agent.ownerWallet,
        expectedProgramId: ctx.getSolagentProgramId(),
      });

      const explorerUrl = getSolanaExplorerTxUrl(parsed.data.signature, ctx.cluster);
      await ctx.repo.markPermissionsOnChainSynced(agent.id, parsed.data.signature, explorerUrl);
      const updated = await ctx.repo.getAgentById(agent.id);
      res.json({ agent: updated, explorerUrl });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
