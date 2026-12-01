import test from 'node:test'
import assert from 'node:assert/strict'
import { access, link, mkdir, mkdtemp, readFile, realpath, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import activate, { checkUrl, git, splitHunks } from './main.mjs'

async function fixture(t, name = 'repo') {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'scm-security-')))
  const repo = path.join(root, name)
  await mkdir(repo)
  for (const args of [['init', '-q', '-b', 'main'], ['config', 'user.email', 'audit@example.invalid'], ['config', 'user.name', 'Audit Fixture']]) {
    assert.equal((await git(repo, args)).code, 0)
  }
  const handlers = {}
  const launches = []
  const plugin = activate({
    log() {},
    panels: { handle: (name, fn) => { handlers[name] = fn } },
    host: {
      async call(method, params) {
        if (method === 'workspace.readContext') return { workspaceId: 'w' }
        if (method === 'workspace.list') return { workspaces: [{ id: 'w', name: 'fixture', kind: 'folder', path: repo }] }
        if (method === 'settings.get') return { settings: {} }
        if (method === 'agent.launch') launches.push(params)
      }
    }
  })
  t.after(async () => { plugin.dispose(); await rm(root, { recursive: true, force: true }) })
  await handlers['scm.status']()
  const run = (action, extra) => handlers['scm.run']({ repo, action, ...extra })
  return { root, repo, handlers, launches, run }
}

const missing = (file) => access(file).then(() => false, () => true)

test('single-file stage, unstage and discard use literal filenames', async (t) => {
  const { repo, run } = await fixture(t)
  for (const name of ['*.txt', 'other.txt']) await writeFile(path.join(repo, name), 'base\n')
  await run('commit', { all: true, message: 'base' })
  for (const name of ['*.txt', 'other.txt']) await writeFile(path.join(repo, name), 'changed\n')
  await run('discard', { paths: ['*.txt'] })
  assert.equal(await readFile(path.join(repo, '*.txt'), 'utf8'), 'base\n')
  assert.equal(await readFile(path.join(repo, 'other.txt'), 'utf8'), 'changed\n')
  await writeFile(path.join(repo, '*.txt'), 'changed again\n')
  await run('stage', { paths: ['*.txt'] })
  assert.equal((await git(repo, ['diff', '--cached', '--name-only', '-z'])).stdout, '*.txt\0')
  await run('stage', { paths: ['other.txt'] })
  await run('unstage', { paths: ['*.txt'] })
  assert.equal((await git(repo, ['diff', '--cached', '--name-only', '-z'])).stdout, 'other.txt\0')
})

test('hunk staging commits only the chosen section of a wildcard-named file', async (t) => {
  const { repo, handlers, run } = await fixture(t)
  const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`)
  const file = path.join(repo, '*.txt')
  await writeFile(file, lines.join('\n')) // also exercise a file without a final newline
  await run('commit', { all: true, message: 'base' })
  lines[1] = 'selected section'
  lines[35] = 'leave this section unstaged'
  await writeFile(file, lines.join('\n'))
  const diff = async (staged = false) => (await handlers['scm.diff']({ repo, path: '*.txt', staged })).text
  const hunks = splitHunks(await diff()).hunks
  assert.equal(hunks.length, 2)
  await run('hunk', { path: '*.txt', hunk: hunks[0] })
  assert.match(await diff(true), /selected section/)
  assert.doesNotMatch(await diff(true), /leave this section unstaged/)
  assert.match(await diff(), /leave this section unstaged/)
  await run('commit', { message: 'selected hunk only' })
  const committed = (await git(repo, ['show', 'HEAD:*.txt'])).stdout
  assert.match(committed, /selected section/)
  assert.doesNotMatch(committed, /leave this section unstaged/)
  assert.match(await readFile(file, 'utf8'), /leave this section unstaged/)
  const [remaining] = splitHunks(await diff()).hunks
  await run('hunk', { path: '*.txt', hunk: remaining })
  const [staged] = splitHunks(await diff(true)).hunks
  await run('hunk', { path: '*.txt', hunk: staged, staged: true })
  assert.equal(await diff(true), '')
  const [unstaged] = splitHunks(await diff()).hunks
  await run('hunk', { path: '*.txt', hunk: unstaged, discard: true })
  assert.equal(await readFile(file, 'utf8'), committed)
})

test('status cannot invoke a repository fsmonitor hook', async (t) => {
  const { root, repo, handlers } = await fixture(t)
  const marker = path.join(root, 'fsmonitor-ran')
  const hook = path.join(root, 'fsmonitor.sh')
  await writeFile(hook, `#!/bin/sh\nprintf proof > '${marker}'\nprintf 'token\\0'\n`, { mode: 0o700 })
  await writeFile(path.join(repo, 'file.txt'), 'base\n')
  assert.equal((await git(repo, ['add', '.'])).code, 0)
  await git(repo, ['config', 'core.fsmonitor', hook])
  assert.equal((await handlers['scm.status']()).repos.length, 1)
  assert.ok(await missing(marker))
})

test('diff and hunk staging never invoke textconv or external diff programs', async (t) => {
  const { root, repo, handlers, run } = await fixture(t)
  const marker = path.join(root, 'converter-ran')
  const hook = path.join(root, 'converter.sh')
  await writeFile(hook, `#!/bin/sh\nprintf proof > '${marker}'\nprintf 'converted\\n'\n`, { mode: 0o700 })
  await writeFile(path.join(repo, 'file.txt'), 'base\n')
  await writeFile(path.join(repo, '.gitattributes'), '*.txt diff=audit\n')
  await run('commit', { all: true, message: 'base' })
  await git(repo, ['config', 'diff.audit.textconv', hook])
  await git(repo, ['config', 'diff.external', hook])
  await writeFile(path.join(repo, 'file.txt'), 'changed\n')
  const text = (await handlers['scm.diff']({ repo, path: 'file.txt' })).text
  assert.match(text, /\+changed/)
  await run('hunk', { path: 'file.txt', hunk: splitHunks(text).hunks[0] })
  assert.ok(await missing(marker))
})

test('file handlers reject symlink traversal outside the repository', async (t) => {
  const { root, repo, handlers, run } = await fixture(t)
  const outside = path.join(root, 'outside')
  await mkdir(outside)
  await writeFile(path.join(outside, 'dummy-secret.txt'), 'synthetic secret only\n')
  await symlink(outside, path.join(repo, 'escape'), 'dir')
  await symlink(path.join(outside, 'dummy-secret.txt'), path.join(repo, 'leaf'))
  await assert.rejects(handlers['scm.diff']({ repo, path: 'escape/dummy-secret.txt', untracked: true }), /symlink leaves/)
  await assert.rejects(handlers['scm.open']({ repo, path: 'leaf' }), /symlink leaves/)
  await assert.rejects(run('stage', { paths: ['escape/dummy-secret.txt'] }), /symlink leaves/)
  // Git can still stage a symlink as a symlink, without reading its target.
  await run('stage', { paths: ['leaf'] })
  assert.match((await git(repo, ['ls-files', '--stage', 'leaf'])).stdout, /^120000 /)
  await writeFile(path.join(repo, 'deleted.txt'), 'tracked\n')
  await run('commit', { all: true, message: 'track files' })
  await rm(path.join(repo, 'deleted.txt'))
  await run('stage', { paths: ['deleted.txt'] })
  assert.match((await git(repo, ['diff', '--cached', '--name-status'])).stdout, /D\s+deleted.txt/)
})

test('agent prompts carry literal JSON paths, not interpolated shell examples', async (t) => {
  const { repo, handlers, launches } = await fixture(t, 'repo $(printf nope)\n"quoted"')
  await handlers['scm.generateMessage']({ repo })
  const prompt = launches.at(-1).prompt
  const data = JSON.parse(prompt.split('\n').at(-1))
  assert.equal(data.repository, repo)
  assert.equal(data.messageFile, path.join(repo, '.git', 'ORCA_COMMIT_MSG'))
  assert.doesNotMatch(prompt, /git -C/)
  assert.ok(prompt.split('\n').slice(0, -1).every((line) => !line.includes(repo)))
})

test('commit-message reads require a request and reject symlinks and hardlinks', async (t) => {
  const { root, repo, handlers, launches } = await fixture(t)
  const target = path.join(root, 'dummy-secret.txt')
  await writeFile(target, 'synthetic secret only\n')
  const file = path.join(repo, '.git', 'ORCA_COMMIT_MSG')
  await symlink(target, file)
  assert.equal((await handlers['scm.readMessage']({ repo })).message, null)
  await handlers['scm.generateMessage']({ repo })
  assert.equal(JSON.parse(launches.at(-1).prompt.split('\n').at(-1)).messageFile, file)
  await symlink(target, file)
  await assert.rejects(handlers['scm.readMessage']({ repo }), /Unsafe commit message/)
  assert.equal(await readFile(target, 'utf8'), 'synthetic secret only\n')
  await handlers['scm.generateMessage']({ repo })
  await link(target, file)
  await assert.rejects(handlers['scm.readMessage']({ repo }), /Unsafe commit message/)
  await handlers['scm.generateMessage']({ repo })
  await writeFile(file, 'fix: intended message\n')
  await utimes(file, new Date(0), new Date(0))
  assert.equal((await handlers['scm.readMessage']({ repo })).message, 'fix: intended message')
})

test('clone URLs exclude credential-bearing URLs and arbitrary helper protocols', () => {
  for (const url of ['https://github.com/owner/repo.git', 'git@github.com:owner/repo.git', 'ssh://git@github.com/owner/repo.git', '/local/repo.git']) assert.ok(checkUrl(url), url)
  for (const url of ['https://audit:DUMMY@host/repo.git', 'https://DUMMY@host/repo.git', 'ext::payload', 'fd::3', 'hg::https://host/repo', 'custom://host/repo']) assert.ok(!checkUrl(url), url)
})

test('command output redacts embedded URL credentials', async (t) => {
  const { repo, run, handlers } = await fixture(t)
  await writeFile(path.join(repo, 'file.txt'), 'base\n')
  await run('commit', { all: true, message: 'fixture https://audit:DUMMY@host/repo.git' })
  const output = JSON.stringify(await handlers['scm.output']())
  assert.doesNotMatch(output, /DUMMY/)
  assert.match(output, /redacted/)
})
