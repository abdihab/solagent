import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppInstance, createApp } from '@solagent/backend/app';

let appPromise: Promise<AppInstance> | null = null;

function getApp(): Promise<AppInstance> {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const instance = await getApp();
  instance.app(req as any, res as any);
}
