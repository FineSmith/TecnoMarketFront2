import { writeFile } from 'node:fs/promises';

const configuredHost = process.env.API_BASE_URL?.trim() ?? '';
const configuredUrl = configuredHost
  ? new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(configuredHost) ? configuredHost : `https://${configuredHost}`)
  : null;

if (configuredUrl && configuredUrl.protocol !== 'https:' && configuredUrl.protocol !== 'http:') {
  throw new Error('API_BASE_URL must use HTTP or HTTPS.');
}

const config = {
  apiBaseUrl: configuredUrl?.origin ?? ''
};

await writeFile(
  new URL('../public/runtime-config.js', import.meta.url),
  `window.TECNOMARKET_CONFIG = ${JSON.stringify(config)};\n`,
  'utf8'
);
