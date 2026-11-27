import crypto from 'node:crypto';
import { Router } from 'express';
import {
  ConfirmExecutionSchema,
  CreateTaskProposalSchema,
  RejectProposalSchema,
  SolanaPubkeySchema,
  deriveExecutionPda,
  deriveProposalPda,
  getSolanaExplorerTxUrl,
} from '@solagent/shared';
import { AgentOrchestrator, evaluatePermissions } from '@solagent/ai-engine';
import { SolagentRepository } from '../db/repositories.js';
import { SolanaClient } from '../solana/devnetClient.js';
import { buildUnsignedProposalTransaction, computeSummaryHash } from '../solana/txBuilder.js';

export interface ProposalsRouterContext {
  repo: SolagentRepository;
  solana: SolanaClient;
  orchestrator: () => AgentOrchestrator;
  getSolagentProgramId: () => string;
  cluster: 'devnet' | 'mainnet-beta' | 'testnet';
}

export function createProposalsRouter(ctx: ProposalsRouterContext): Router {
  const router = Router();

  router.get('/proposals', async (req, res, next) => {
    try {
      const agentId = typeof req.query.agentId === 'string' ? req.query.agentId : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const proposals = await ctx.repo.listProposals({ agentId, status });
      res.json({ proposals });
    } catch (err) {
      next(err);
    }
  });

  router.get('/proposals/:id', async (req, res, next) => {
    try {
      const proposal = await ctx.repo.getProposalById(req.params.id);
      if (!proposal) {
        res.status(404).json({ error: 'Proposal not found' });
        return;
      }
      res.json({ proposal });
    } catch (err) {
      next(err);
    }
  });

  router.post('/agents/:id/proposals', async (req, res, next) => {
    try {
      const parsed = CreateTaskProposalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid task prompt', details: parsed.error.flatten() });
        return;
      }

      const agent = await ctx.repo.getAgentById(req.params.id);
      if (!agent || !agent.permissions) {
        res.status(404).json({ error: 'Agent or permission policy not found' });
        return;
      }

      const programId = ctx.getSolagentProgramId();
      const { plan, permissionChecks } = await ctx.orchestrator().interpretAndValidateTask({
        agent,
        permissions: agent.permissions,
        taskPrompt: parsed.data.taskPrompt,
        solagentProgramId: programId,
        executionMode: parsed.data.executionMode,
      });

      const expiresAtIso = new Date(
        Date.now() + parsed.data.expiresInMinutes * 60 * 1000
      ).toISOString();

      const [proposalPda] = deriveProposalPda(agent.agentPda, agent.nonce, programId);
      const [executionPda] = deriveExecutionPda(proposalPda, programId);

      let unsignedTxBase64: string | null = null;
      let recentBlockhash: string | null = null;
      let summaryHash = computeSummaryHash({
        agentId: agent.id,
        ownerWallet: agent.ownerWallet,
        nonce: agent.nonce,
        targetProgram: plan.targetProgram,
        instructionType: plan.instructionType,
        lamports: plan.lamports,
        recipientAddress: plan.recipientAddress,
        memoText: plan.memoText,
      });

      let status: 'pending' | 'blocked' = permissionChecks.allowed ? 'pending' : 'blocked';

      if (permissionChecks.allowed) {
        try {
          const built = await buildUnsignedProposalTransaction({
            solana: ctx.solana,
            agent,
            plan,
            nonce: agent.nonce,
            expiresAtIso,
            solagentProgramId: programId,
          });
          unsignedTxBase64 = built.unsignedTxBase64;
          recentBlockhash = built.recentBlockhash;
          summaryHash = built.summaryHash;
        } catch (err) {
          // If Anchor program isn't deployed or RPC failed, surface clear reason if Anchor-specific
          if (parsed.data.executionMode === 'anchor_registry') {
            res.status(400).json({ error: (err as Error).message });
            return;
          }
          // Otherwise allow saving pending proposal; fresh blockhash will be fetched on approve
        }
      }

      const proposal = await ctx.repo.createProposal({
        id: crypto.randomUUID(),
        agentId: agent.id,
        ownerWallet: agent.ownerWallet,
        nonce: agent.nonce,
        proposalPda: proposalPda.toBase58(),
        executionPda: executionPda.toBase58(),
        taskPrompt: parsed.data.taskPrompt,
        targetProgram: plan.targetProgram,
        instructionType: plan.instructionType,
        lamports: plan.lamports,
        recipientAddress: plan.recipientAddress,
        memoText: plan.memoText,
        explanation: plan.explanation,
        riskSummary: plan.riskSummary,
        summaryHash,
        providerUsed: plan.providerUsed,
        executionMode: parsed.data.executionMode,
        parametersJson: plan.parameters,
        permissionChecks,
        status,
        unsignedTxBase64,
        recentBlockhash,
        expiresAt: expiresAtIso,
      });

      res.status(201).json({ proposal });
    } catch (err) {
      next(err);
    }
  });

  router.post('/proposals/:id/approve', async (req, res, next) => {
    try {
      const walletParsed = SolanaPubkeySchema.safeParse(req.body?.ownerWallet);
      if (!walletParsed.success) {
        res.status(400).json({ error: 'Valid ownerWallet public key is required to approve.' });
        return;
      }

      const proposal = await ctx.repo.getProposalById(req.params.id);
      if (!proposal) {
        res.status(404).json({ error: 'Proposal not found' });
        return;
      }

      if (proposal.ownerWallet !== walletParsed.data) {
        res.status(403).json({ error: 'Wallet mismatch: only the agent owner wallet can approve.' });
        return;
      }

      if (proposal.status !== 'pending' && proposal.status !== 'approved') {
        res.status(409).json({
          error: `Proposal cannot be approved because its status is "${proposal.status}".`,
        });
        return;
      }

      if (new Date(proposal.expiresAt).getTime() <= Date.now()) {
        await ctx.repo.expireOverdueProposals();
        res.status(400).json({ error: 'Proposal has expired and can no longer be approved.' });
        return;
      }

      const agent = await ctx.repo.getAgentById(proposal.agentId);
      if (!agent || !agent.permissions) {
        res.status(404).json({ error: 'Associated agent or policy not found.' });
        return;
      }

      // Re-validate live policy right before signing!
      const liveChecks = evaluatePermissions(agent, agent.permissions, {
        targetProgram: proposal.targetProgram,
        instructionType: proposal.instructionType,
        lamports: proposal.lamports,
        recipientAddress: proposal.recipientAddress,
        memoText: proposal.memoText,
        explanation: proposal.explanation,
        riskSummary: proposal.riskSummary,
        aiConfidence: 1,
        providerUsed: proposal.providerUsed,
        outOfScopeDetected: false,
        parameters: proposal.parametersJson,
      });

      if (!liveChecks.allowed) {
        res.status(403).json({
          error: 'Proposal failed live permission re-validation.',
          reasons: liveChecks.reasons,
          permissionChecks: liveChecks,
        });
        return;
      }

      const built = await buildUnsignedProposalTransaction({
        solana: ctx.solana,
        agent,
        plan: {
          targetProgram: proposal.targetProgram,
          instructionType: proposal.instructionType,
          lamports: proposal.lamports,
          recipientAddress: proposal.recipientAddress,
          memoText: proposal.memoText,
          explanation: proposal.explanation,
          riskSummary: proposal.riskSummary,
          aiConfidence: 1,
          providerUsed: proposal.providerUsed,
          outOfScopeDetected: false,
          parameters: proposal.parametersJson,
        },
        nonce: proposal.nonce,
        expiresAtIso: proposal.expiresAt,
        solagentProgramId: ctx.getSolagentProgramId(),
      });

      const updated = await ctx.repo.markProposalApproved(
        proposal.id,
        built.unsignedTxBase64,
        built.recentBlockhash
      );

      res.json({
        proposal: updated,
        unsignedTxBase64: built.unsignedTxBase64,
        recentBlockhash: built.recentBlockhash,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/proposals/:id/reject', async (req, res, next) => {
    try {
      const parsed = RejectProposalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid rejection payload', details: parsed.error.flatten() });
        return;
      }

      const proposal = await ctx.repo.getProposalById(req.params.id);
      if (!proposal) {
        res.status(404).json({ error: 'Proposal not found' });
        return;
      }

      if (proposal.ownerWallet !== parsed.data.ownerWallet) {
        res.status(403).json({ error: 'Only the agent owner wallet can reject this proposal.' });
        return;
      }

      if (proposal.status !== 'pending' && proposal.status !== 'approved') {
        res.status(409).json({
          error: `Proposal cannot be rejected because its status is "${proposal.status}".`,
        });
        return;
      }

      const updated = await ctx.repo.markProposalRejected(proposal.id, parsed.data.reason);
      res.json({ proposal: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/proposals/:id/confirm', async (req, res, next) => {
    try {
      const parsed = ConfirmExecutionSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid execution confirmation payload', details: parsed.error.flatten() });
        return;
      }

      const proposal = await ctx.repo.getProposalById(req.params.id);
      if (!proposal) {
        res.status(404).json({ error: 'Proposal not found' });
        return;
      }

      if (proposal.ownerWallet !== parsed.data.ownerWallet) {
        res.status(403).json({ error: 'Only the agent owner wallet can confirm execution.' });
        return;
      }

      if (proposal.status !== 'approved') {
        res.status(409).json({
          error: `Proposal must be in "approved" state before execution confirmation (current: "${proposal.status}").`,
        });
        return;
      }

      // Replay protection: ensure signature has never been claimed by another proposal
      const existingSig = await ctx.repo.findProposalBySignature(parsed.data.signature);
      if (existingSig) {
        res.status(409).json({
          error: 'Replay blocked: this Solana transaction signature has already been recorded.',
        });
        return;
      }

      const verified = await ctx.solana.verifyConfirmedTransaction({
        signature: parsed.data.signature,
        expectedSigner: proposal.ownerWallet,
        expectedProgramId: proposal.targetProgram,
      });

      const explorerUrl = getSolanaExplorerTxUrl(parsed.data.signature, ctx.cluster);
      const updated = await ctx.repo.markProposalExecuted(
        proposal.id,
        parsed.data.signature,
        explorerUrl,
        verified.slot
      );

      res.json({
        proposal: updated,
        verification: verified,
        explorerUrl,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  return router;
}
