#!/usr/bin/env bash
set -euo pipefail

echo "=== SOLAGENT Anchor Build & Devnet Deploy ==="
cd "$(dirname "$0")/.."

solana config set --url https://api.devnet.solana.com
solana balance || true

echo "Building Anchor program..."
anchor build

echo "Syncing program ID keys..."
anchor keys sync

PROGRAM_ID=$(solana address -k target/deploy/solagent-keypair.json)
echo "Program ID: $PROGRAM_ID"

echo "Deploying to Solana Devnet..."
anchor deploy --provider.cluster devnet

mkdir -p idl
cp target/idl/solagent.json idl/solagent.json

echo ""
echo "Deployment complete!"
echo "Update your root .env with:"
echo "  SOLAGENT_PROGRAM_ID=$PROGRAM_ID"
echo "  VITE_SOLAGENT_PROGRAM_ID=$PROGRAM_ID"
