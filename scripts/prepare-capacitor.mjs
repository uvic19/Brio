import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const appHtml = resolve('dist/app/index.html');
const androidIndex = resolve('android/app/src/main/assets/public/index.html');

if (!existsSync(appHtml)) {
  throw new Error('dist/app/index.html not found. Run npm run build first.');
}

if (existsSync(resolve('android/app/src/main/assets/public'))) {
  copyFileSync(appHtml, androidIndex);
  console.log('Synced dist/app/index.html -> android/app/src/main/assets/public/index.html');
}
