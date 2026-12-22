import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

export async function fixture() {
  const base = join(process.cwd(), 'runs');
  await mkdir(base, { recursive: true });
  const home = await mkdtemp(join(base, 'test-'));
  const root = join(home, 'target-app');
  await mkdir(root);
  for (const name of ['package.json', 'src', 'test']) {
    await cp(join(process.cwd(), 'target-app', name), join(root, name), { recursive: true });
  }
  return { home, root, scratch: join(home, 'state', 'scratch'), demo: true,
    clean: () => rm(home, { recursive: true, force: true }) };
}
