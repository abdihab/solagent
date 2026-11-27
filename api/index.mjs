import { createApp } from '@solagent/backend/app';

let appPromise = null;

function getApp() {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req, res) {
  const instance = await getApp();
  instance.app(req, res);
}
