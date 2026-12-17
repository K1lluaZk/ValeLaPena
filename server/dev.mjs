import { spawn } from 'node:child_process';

const proxyPort = process.env.MOBILEAPI_PROXY_PORT ?? '8787';
const apiServer = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit', env: { ...process.env, PORT: proxyPort } });
const viteEnv = { ...process.env, MOBILEAPI_PROXY_PORT: proxyPort };
delete viteEnv.MOBILEAPI_API_KEY;
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1'], { stdio: 'inherit', env: viteEnv });
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  apiServer.kill();
  vite.kill();
  process.exitCode = code;
}
apiServer.on('error', (error) => { console.error('No se pudo iniciar el servidor de API:', error.message); stop(1); });
vite.on('error', (error) => { console.error('No se pudo iniciar Vite:', error.message); stop(1); });
apiServer.on('exit', (code) => { if (!stopping && code !== 0) stop(code ?? 1); });
vite.on('exit', (code) => { if (!stopping) stop(code ?? 0); });
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
