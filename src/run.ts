import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getAgentConfig, getApiPort } from './config.js';

type RunMode = 'web' | 'cli';

function resolveScriptPath(relativeFromRoot: string): string {
  return fileURLToPath(new URL(`../${relativeFromRoot}`, import.meta.url));
}

function spawnTsx(
  scriptRelativePath: string,
  stdio: 'inherit' | ['ignore', 'inherit', 'inherit'],
): ChildProcess {
  const scriptPath = resolveScriptPath(scriptRelativePath);
  return spawn(process.execPath, ['--import', 'tsx', scriptPath], {
    stdio,
    env: process.env,
  });
}

function stopChild(child: ChildProcess | null): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const forceKillTimer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
      resolve();
    }, 1500);

    child.once('exit', () => {
      clearTimeout(forceKillTimer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

async function waitForApiReady(port: number, apiProcess: ChildProcess): Promise<void> {
  const deadline = Date.now() + 8000;
  const healthUrl = `http://localhost:${port}/products`;

  while (Date.now() < deadline) {
    if (apiProcess.exitCode !== null || apiProcess.signalCode !== null) {
      throw new Error(`A API encerrou antes de ficar pronta (código ${apiProcess.exitCode ?? 1}).`);
    }
    try {
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(500) });
      if (response.ok) return;
    } catch {
      // API ainda inicializando.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error(`Tempo esgotado aguardando a API da loja na porta ${port}.`);
}

/** Sobe a API da loja e a interface escolhida (web ou cli) em um único comando (D-31). */
async function main(): Promise<void> {
  const rawMode = process.argv[2];
  if (rawMode !== 'web' && rawMode !== 'cli') {
    console.error('Uso: tsx src/run.ts <web|cli>');
    process.exit(1);
  }
  const mode: RunMode = rawMode;

  try {
    getAgentConfig();
  } catch (err) {
    console.error(`[erro] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const apiPort = getApiPort();
  const apiChild = spawnTsx('src/api/server.ts', ['ignore', 'inherit', 'inherit']);
  let uiChild: ChildProcess | null = null;
  let shuttingDown = false;

  async function shutdown(exitCode: number): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    await Promise.all([stopChild(uiChild), stopChild(apiChild)]);
    process.exit(exitCode);
  }

  process.on('SIGINT', () => void shutdown(0));
  process.on('SIGTERM', () => void shutdown(0));

  try {
    await waitForApiReady(apiPort, apiChild);
  } catch (err) {
    console.error(`[erro] ${err instanceof Error ? err.message : String(err)}`);
    await shutdown(1);
    return;
  }

  const uiScript = mode === 'web' ? 'src/interfaces/web.ts' : 'src/interfaces/cli.ts';
  uiChild = spawnTsx(uiScript, 'inherit');

  apiChild.once('exit', (code) => {
    if (!shuttingDown) {
      console.error(`\n[erro] API da loja encerrou inesperadamente (código ${code ?? 1}).`);
      void shutdown(1);
    }
  });

  uiChild.once('exit', (code) => {
    if (!shuttingDown) {
      void shutdown(code ?? 0);
    }
  });
}

void main();
