// Test-app lifecycle for the e2e suites.
//
// The Playwright tests start the app themselves: the backend (uvicorn) and the
// frontend (Vite dev server) run on ports of their own, against a database of
// their own, so nothing else needs to be running and the user's data file
// (data/accountable.db) is never touched. Each run ends by stopping the app
// and removing the e2e test database.
//
// The processes spawned here are the same ones `npm run dev` runs:
//   backend:  uv run uvicorn backend.main:app --host 0.0.0.0 --port <port>
//   frontend: npm run dev:frontend  (the frontend workspace's `vite`)

import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const isWindows = process.platform === 'win32';

// The e2e app runs on ports of its own, deliberately different from
// `npm run dev`'s 5173/5174, so the suite can run alongside a dev server.
// Override with E2E_FRONTEND_PORT / E2E_BACKEND_PORT if they clash.
export const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT ?? 5193);
export const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 5194);

const repoRoot = path.resolve(__dirname, '..', '..');

// The e2e test database: separate from the user's data file and from the
// backend pytest database (which pytest gives a unique name per run). Removed
// at the end of the run; a stale leftover is removed on the next start.
export const TEST_DB_PATH = path.join(
    repoRoot,
    'data',
    'e2e-test-accountable.db',
);
const logDir = path.join(repoRoot, 'data', 'e2e-logs');

// Variables that must never reach the e2e app, even when a developer .env
// (loaded by Vite via envDir and by the backend via load_dotenv) or the
// surrounding shell defines them: the suites sign in through the test auth
// fallback on SQLite and never touch Supabase or the deployment database,
// so CI needs no secrets. They are set to '' rather than deleted because an
// existing (empty) process variable wins over .env file values in both
// loaders, while a deleted variable would be refilled from the .env file.
const SUPABASE_ENV_KEYS = [
    'DATABASE_URL',
    'SUPABASE_URL',
    'SUPABASE_JWT_SECRET',
    'SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
] as const;

function withoutSupabase(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const cleaned = { ...env };
    for (const key of SUPABASE_ENV_KEYS) {
        cleaned[key] = '';
    }
    return cleaned;
}

// Environment that points the backend at the e2e test database. The backend
// picks the test path when ACCOUNTABLE_ENV=test (see backend/database.py).
function testEnv(): NodeJS.ProcessEnv {
    return withoutSupabase({
        ...process.env,
        ACCOUNTABLE_ENV: 'test',
        ACCOUNTABLE_TEST_DB_PATH: TEST_DB_PATH,
        // Test-only provider stub: the e2e suite never touches the live
        // ExchangeRate-API. Override with ACCOUNTABLE_EXCHANGE_RATE_STUB
        // (success | throttled | error) when running the suite manually.
        ACCOUNTABLE_EXCHANGE_RATE_STUB:
            process.env.ACCOUNTABLE_EXCHANGE_RATE_STUB ?? 'success',
    });
}

// Environment that tells Vite which ports to use (see frontend/vite.config.ts).
// The Supabase variables are blanked so the frontend picks its test auth
// mode (see frontend/src/lib/auth.ts) instead of signing in against the
// project in a developer's .env.
function frontendEnv(): NodeJS.ProcessEnv {
    return withoutSupabase({
        ...process.env,
        ACCOUNTABLE_FRONTEND_PORT: String(FRONTEND_PORT),
        ACCOUNTABLE_BACKEND_PORT: String(BACKEND_PORT),
    });
}

interface RunningApp {
    backend: ChildProcess | null;
    frontend: ChildProcess | null;
}

// Module-level state: the worker-scoped fixture in fixtures.ts owns this, and
// with workers: 1 there is exactly one app instance for the whole run.
let app: RunningApp = { backend: null, frontend: null };

function spawnCommand(
    command: string,
    args: string[],
    env: NodeJS.ProcessEnv,
    logName: string,
): ChildProcess {
    fs.mkdirSync(logDir, { recursive: true });
    const logPath = path.join(logDir, `${logName}.log`);
    const fd = fs.openSync(logPath, 'w');
    const child = spawn(command, args, {
        cwd: repoRoot,
        env,
        // On POSIX, detach so the whole process tree shares one process group that
        // can be killed at once; on Windows, go through the shell so npm (.cmd)
        // resolves, and kill the tree with taskkill instead.
        detached: !isWindows,
        shell: isWindows,
        stdio: ['ignore', fd, fd],
    });
    // Never let a spawned process keep the test worker alive on its own.
    child.unref();
    child.on('error', (error) => {
        try {
            fs.appendFileSync(
                logPath,
                `\n[spawn error] ${error instanceof Error ? error.stack : String(error)}\n`,
            );
        } catch {
            // Logging is best effort.
        }
    });
    child.on('exit', () => {
        try {
            fs.closeSync(fd);
        } catch {
            // Already closed.
        }
    });
    return child;
}

function killProcessTree(child: ChildProcess | null): void {
    if (
        !child ||
        child.pid === undefined ||
        child.exitCode !== null ||
        child.signalCode !== null
    ) {
        return;
    }
    try {
        if (isWindows) {
            spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
                stdio: 'ignore',
            }).unref();
        } else {
            // The child is a process-group leader (spawned detached), so killing the
            // negative pid takes down npm, uvicorn and Vite together.
            process.kill(-child.pid, 'SIGKILL');
        }
    } catch {
        // Already gone — fine.
    }
}

function waitForExit(child: ChildProcess, timeoutMs = 15_000): Promise<void> {
    return new Promise((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) {
            resolve();
            return;
        }
        const timer = setTimeout(resolve, timeoutMs);
        child.once('exit', () => {
            clearTimeout(timer);
            resolve();
        });
    });
}

const delay = (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms));

async function urlResponds(url: string): Promise<boolean> {
    try {
        const response = await fetch(url, {
            signal: AbortSignal.timeout(2000),
        });
        return response.ok;
    } catch {
        return false;
    }
}

async function waitForUrl(
    url: string,
    description: string,
    timeoutMs = 120_000,
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await urlResponds(url)) return;
        await delay(250);
    }
    throw new Error(
        `${description} at ${url} did not become ready within ${timeoutMs}ms. ` +
            `See the logs in ${logDir}.`,
    );
}

async function waitForPortFree(
    port: number,
    timeoutMs = 15_000,
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (!(await urlResponds(`http://localhost:${port}/api/health`))) return;
        await delay(100);
    }
    throw new Error(`Port ${port} is still serving after the app was stopped.`);
}

function removeTestDatabase(): void {
    for (const file of [
        TEST_DB_PATH,
        `${TEST_DB_PATH}-journal`,
        `${TEST_DB_PATH}-wal`,
        `${TEST_DB_PATH}-shm`,
    ]) {
        try {
            fs.rmSync(file, { force: true });
        } catch {
            // Best effort: "cleaned up after run where possible".
        }
    }
}

// Starts the app (backend + frontend) against the e2e test database and waits
// until both respond. Idempotent; called by the worker-scoped fixture.
export async function ensureApp(): Promise<void> {
    if (app.backend || app.frontend) return;
    // A stale database from an aborted run would otherwise be reused; start clean.
    removeTestDatabase();
    app.backend = spawnCommand(
        'uv',
        [
            'run',
            'uvicorn',
            'backend.main:app',
            '--host',
            '0.0.0.0',
            '--port',
            String(BACKEND_PORT),
        ],
        testEnv(),
        'backend',
    );
    app.frontend = spawnCommand(
        'npm',
        ['run', 'dev:frontend'],
        frontendEnv(),
        'frontend',
    );
    await waitForUrl(`http://localhost:${BACKEND_PORT}/api/health`, 'Backend');
    await waitForUrl(`http://localhost:${FRONTEND_PORT}/`, 'Frontend');
}

// Stops the app and removes the e2e test database.
export async function stopApp(): Promise<void> {
    const { backend, frontend } = app;
    app = { backend: null, frontend: null };
    killProcessTree(backend);
    killProcessTree(frontend);
    await Promise.all([
        backend ? waitForExit(backend) : Promise.resolve(),
        frontend ? waitForExit(frontend) : Promise.resolve(),
    ]);
    removeTestDatabase();
}

// Kills the backend process and starts a fresh one on the same port, to prove
// that every change is kept across an app restart. The frontend stays up; its
// /api proxy reconnects once the backend is listening again.
export async function restartBackend(): Promise<void> {
    const old = app.backend;
    if (!old) throw new Error('restartBackend: the backend is not running');
    app.backend = null;
    killProcessTree(old);
    await waitForExit(old);
    await waitForPortFree(BACKEND_PORT);
    app.backend = spawnCommand(
        'uv',
        [
            'run',
            'uvicorn',
            'backend.main:app',
            '--host',
            '0.0.0.0',
            '--port',
            String(BACKEND_PORT),
        ],
        testEnv(),
        'backend',
    );
    await waitForUrl(
        `http://localhost:${BACKEND_PORT}/api/health`,
        'Backend (after restart)',
    );
}

// Runs the documented reset command (`npm run seed`) against the e2e test
// database, bringing it back to the fixed sample data.
export async function resetToSampleData(): Promise<void> {
    const child = spawnCommand('npm', ['run', 'seed'], testEnv(), 'seed');
    const exitCode = await new Promise<number | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), 60_000);
        child.once('exit', (code) => {
            clearTimeout(timer);
            resolve(code);
        });
    });
    if (exitCode !== 0) {
        throw new Error(
            `npm run seed exited with code ${exitCode ?? 'null (timeout)'}; ` +
                `see ${path.join(logDir, 'seed.log')}`,
        );
    }
}

// Best-effort cleanup if the test worker is interrupted: never leave the app
// running behind a killed worker.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
        killProcessTree(app.backend);
        killProcessTree(app.frontend);
    });
}
process.on('exit', () => {
    killProcessTree(app.backend);
    killProcessTree(app.frontend);
});
