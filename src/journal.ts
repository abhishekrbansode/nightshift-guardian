import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

export async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

export async function atomicWrite(path: string, value: string): Promise<void> {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    const file = await open(temporary, 'wx', 0o600);
    try {
      await file.writeFile(value);
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporary, path);
    const parent = await open(directory, 'r');
    try {
      await parent.sync();
    } finally {
      await parent.close();
    }
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function saveJson(path: string, value: unknown): Promise<void> {
  await atomicWrite(path, `${JSON.stringify(value, null, 2)}\n`);
}

export async function log(path: string, message: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const line = `${new Date().toISOString()} ${message}\n`;
  await appendFile(path, line);
  if (process.env.VITEST === undefined) process.stdout.write(line);
}

export async function withRunLock<T>(path: string, run: () => Promise<T>): Promise<T> {
  await mkdir(dirname(path), { recursive: true });
  const lock = new DatabaseSync(path);
  try {
    // SQLite's OS-backed lock releases even if the process is killed.
    try {
      lock.exec('BEGIN EXCLUSIVE');
    } catch (error) {
      throw new Error('Cannot acquire the night-shift lock; check for another running process.', { cause: error });
    }
    return await run();
  } finally {
    lock.close();
  }
}
