// Creates the Git repository, pushes it to GitHub and can put the app on GitHub Pages.
// Safe to run again: it picks up where it left off and publishes your latest commit.
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const REPO = 'gym-tracker';
process.chdir(root);

const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q) => {
  process.stdout.write(q);
  return ((await lines.next()).value ?? '').trim();
};
const yes = async (q) => /^y/i.test(await ask(`${q} (y/N) `));
const run = (cmd, args, cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`"${cmd} ${args.slice(0, 2).join(' ')}" did not finish.`);
};
const read = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};

async function main() {
  // 1. The repository on this computer
  if (!existsSync(join(root, '.git'))) run('git', ['init', '-q', '-b', 'main']);
  if (!read('git', ['rev-parse', '--verify', '-q', 'HEAD'])) {
    if (!read('git', ['config', 'user.name']) || !read('git', ['config', 'user.email'])) {
      console.log('Git labels each save with a name and email. Both are visible if the repository is public.');
      run('git', ['config', 'user.name', (await ask('Name: ')) || 'Gym tracker']);
      run('git', ['config', 'user.email', (await ask('Email (blank to leave out): ')) || 'none@localhost']);
    }
    run('git', ['add', '-A']);
    const personal = (read('git', ['ls-files', '--', 'history', 'upper-log.txt']) ?? '').trim();
    if (personal) throw new Error('Your workout history was about to be included. Check .gitignore, then try again.');
    run('git', ['commit', '-q', '-m', 'Build offline gym tracker']);
  } else if (read('git', ['status', '--porcelain'])) {
    console.log('Note: you have changes that are not committed. They are not pushed to the repository, but a new online version would include them.');
  }

  // 2. The repository on GitHub
  const gh = read('gh', ['--version']) !== null;
  if (!read('git', ['remote', 'get-url', 'origin'])) {
    console.log('\nFree GitHub Pages hosting needs a public repository. Anyone could read the code.');
    console.log('Your notes and workout history are left out either way.');
    const visibility = (await yes('Make the repository public?')) ? 'public' : 'private';
    if (gh) {
      if (read('gh', ['auth', 'status']) === null) run('gh', ['auth', 'login', '--web', '--git-protocol', 'https']);
      run('gh', ['repo', 'create', REPO, `--${visibility}`, '--source', '.', '--remote', 'origin']);
    } else {
      const owner = await ask('Your GitHub username: ');
      if (!/^[a-z\d-]+$/i.test(owner)) throw new Error('That is not a GitHub username.');
      console.log(`\nOpen this page and press "Create repository". Leave every other box empty:\nhttps://github.com/new?name=${REPO}&visibility=${visibility}`);
      await ask('Press Enter when it exists. ');
      run('git', ['remote', 'add', 'origin', `https://github.com/${owner}/${REPO}.git`]);
    }
  }
  run('git', ['push', '-u', 'origin', 'HEAD']);
  const url = read('git', ['remote', 'get-url', 'origin']);
  const [, owner, repo] = /github\.com[/:]([^/]+)\/(.+?)(?:\.git)?$/.exec(url) ?? [null, 'OWNER', REPO];
  console.log(`\nCode: https://github.com/${owner}/${repo}`);

  // 3. The app online
  if (!(await yes('\nPut the app online with GitHub Pages now?'))) return;
  execSync('npm install --no-fund --no-audit', { stdio: 'inherit' });
  rmSync(dist, { recursive: true, force: true });
  execSync('npm run build', { stdio: 'inherit' });
  writeFileSync(join(dist, '.nojekyll'), '');
  // Only the built app goes on this branch, and each publish replaces the last.
  run('git', ['init', '-q', '-b', 'gh-pages'], dist);
  run('git', ['add', '-A'], dist);
  run('git', ['-c', 'user.name=Gym tracker', '-c', 'user.email=none@localhost', 'commit', '-q', '-m', 'Publish'], dist);
  run('git', ['push', '-f', url, 'gh-pages'], dist);
  rmSync(join(dist, '.git'), { recursive: true, force: true });

  const on =
    gh &&
    (read('gh', ['api', `repos/${owner}/${repo}/pages`]) !== null ||
      read('gh', ['api', '-X', 'POST', `repos/${owner}/${repo}/pages`, '-f', 'source[branch]=gh-pages', '-f', 'source[path]=/']) !== null);
  if (!on) console.log(`\nOne more step. Open https://github.com/${owner}/${repo}/settings/pages\nand set Source to "Deploy from a branch", Branch to "gh-pages", then Save.`);
  console.log(`\nIn a minute or two, open this in Safari on your iPhone:\nhttps://${owner.toLowerCase()}.github.io/${repo}/\nThen Share > Add to Home Screen.`);
}

try {
  await main();
} catch (e) {
  console.error(`\nStopped: ${e.message}\nFix that and run this again. It continues where it left off.`);
  process.exitCode = 1;
} finally {
  rl.close();
}
