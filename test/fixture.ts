import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

export async function fixture() {
  const base = join(process.cwd(), 'runs');
  await mkdir(base, { recursive: true });
  const home = await mkdtemp(join(base, 'test-'));
  const root = join(home, 'target-app');
  await mkdir(join(root, 'src'), { recursive: true });
  await mkdir(join(root, 'test'), { recursive: true });
  // Pin the seeded test inputs independently of verified live edits in target-app/.
  await copyFile(join(process.cwd(), 'target-app', 'package.json'), join(root, 'package.json'));
  await copyFile(new URL('./fixtures/dispatch.ts.txt', import.meta.url), join(root, 'src', 'dispatch.ts'));
  await copyFile(new URL('./fixtures/dispatch.test.ts.txt', import.meta.url), join(root, 'test', 'dispatch.test.ts'));
  return { home, root, scratch: join(home, 'state', 'scratch'), demo: true,
    clean: () => rm(home, { recursive: true, force: true }) };
}
