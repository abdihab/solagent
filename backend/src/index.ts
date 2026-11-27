import { createApp } from './app.js';
import { loadConfig } from './config.js';

async function start() {
  const config = loadConfig();
  const instance = await createApp({ config });

  const server = instance.app.listen(config.port, () => {
    console.log(
      `[SOLAGENT API] Listening on http://localhost:${config.port} | Cluster: ${config.solanaCluster} | DB: ${instance.db.driver}`
    );
  });

  const shutdown = async () => {
    server.close();
    await instance.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start SOLAGENT backend:', err);
  process.exit(1);
});
