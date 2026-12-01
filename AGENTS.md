# AGENTS.md

Rules for anyone (human or AI agent) changing, tagging or releasing this repository.

Git Source Control is an Orca plugin (`rekanara.git-source-control`) that gives folder workspaces
with many Git repositories a VS Code-style Source Control panel. It is a **community plugin**: it
lives in this repository and is listed in the Orca plugin directory by its version tags. It is not
added to `stablyai/orca-plugins`; that repository only accepts plugins Stably maintains.

## Layout

| Path | What it is |
| --- | --- |
| `orca-plugin.json` | Manifest. The **only** place the version number lives. |
| `worker/main.mjs` | Trusted worker: finds the repositories, runs `git` with fixed argument lists, keeps the status bar item. |
| `worker/main.test.mjs` | End-to-end tests against real temporary repositories and a bare remote. |
| `panel/index.html` | Sidebar panel (plain HTML/JS, no build step). |
| `assets/` | Listing icon and screenshot. The screenshot uses made-up repository names. |

No build step and no dependencies. Keep it that way unless there is a real need.

## Develop

```sh
node --test worker/main.test.mjs     # needs git on PATH
orca plugin validate .               # must print no errors and no warnings
orca plugin dev load .               # rerun with the --approve <fingerprint> it prints
orca plugin dev request . scm.status
orca plugin logs local.git-source-control
```

## Rules that must not break

- **No shell, no command lines from the panel.** The panel sends an action name plus values. The
  worker allows only the actions in `ACTIONS` (looked up with `Object.hasOwn`) and only
  repositories found by the last scan, and checks every value before use: paths with
  `safeRelPath`, branch and tag names with `git check-ref-format`, existing refs with
  `git show-ref`, commits with a hex pattern plus `rev-parse --verify`, remotes against
  `git remote`, URLs with `checkUrl` (no leading `-`, no `ext::`/`fd::`). Git runs through
  `spawn('git', args)`, never a shell. Never build a command string from panel input.
- **Git never prompts or opens an editor** (`GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true`), so
  nothing hangs on input nobody can see.
- **No hard reset and no force push without a lease.** Reset is soft or mixed; force push is
  `--force-with-lease`. Destructive actions ask in the panel first. `window.confirm()` is ignored
  in Orca's sandboxed panel, so use the panel's own `confirm()` dialog.
- **The agent never commits for the person.** *Generate Commit Message* asks the agent to write
  only `.git/ORCA_COMMIT_MSG`; the panel puts it in the message box for review.
- **Only change local workspaces.** Workspaces on SSH or paired hosts are not touched.
- **No tracking, analytics or network calls** of our own. Only `git` talks to the network, and
  only when the person asks or turns on auto fetch.
- **No minified or obfuscated code** (this is required by the Orca listing policy).
- **Keep access small.** Today: `workspace:read` (find the folder), `workspace:write` (only
  `editor.open` for Open File), `agent:read` (agent status), `agent:launch` (Generate Commit
  Message), `settings:own`. Adding a capability, panel, command or a higher `execution` makes every
  existing user approve the update again. Do it only when it is needed, and say so in the
  release notes.
- **`engines.orca` must cover every host method we call.** `orca plugin validate` warns when it
  doesn't. Either raise `engines.orca` or guard the call with `orca.host.has('<method>')`.

## Branches and commits

- `main` is always releasable. Work on a branch (`fix/…`, `feat/…`, `chore/…`) and merge it into `main`.
- Use Conventional Commits: `fix(panel): …`, `feat(worker): …`, `chore(release): v1.2.0`.
- Agents: commit only when asked. **Never push, tag or publish a release unless the user
  explicitly asks for it.**

## Versioning

Use SemVer (`MAJOR.MINOR.PATCH`) in `orca-plugin.json`. Tags are `vX.Y.Z` and always equal the
manifest version.

| Change | Bump |
| --- | --- |
| Bug fix or text change, no new access | PATCH |
| New feature, new setting, or raising `engines.orca` | MINOR |
| New capability, panel or command, a higher `execution`, or removing or renaming a setting or request | MAJOR (MINOR while below 1.0.0) |

Released versions never change:

- Never move, delete or re-push a tag that has been pushed.
- Never reuse a version number. If a release is broken, ship the next PATCH.
- Orca installs the newest `vX.Y.Z` tag and pins the exact commit. A tag that points somewhere
  else breaks every install pinned to it.

## Release checklist

Run from a clean `main` that is up to date with `origin/main`.

1. **Check:** `node --test worker/main.test.mjs` passes and `orca plugin validate .` prints no
   errors **and no warnings**. Load the plugin with `orca plugin dev load .` and, in a folder with
   two or more repositories, try stage/unstage/discard (file and hunk), commit, sync, switch and
   create a branch, a merge conflict with Accept Current/Incoming, Open File and the status bar item.
2. **Bump:** set `version` in `orca-plugin.json` to the new version, then commit it on its own:
   ```sh
   git commit -am "chore(release): vX.Y.Z"
   ```
3. **Confirm the tag matches the manifest:**
   ```sh
   V=$(node -p "require('./orca-plugin.json').version")
   orca plugin release-entry .        # check version, minimumOrca and capabilities are as expected
   ```
4. **Tag that commit with an annotated tag and push it:**
   ```sh
   git tag -a "v$V" -m "v$V"
   git push origin main "v$V"
   ```
5. **Write the GitHub release notes:** list what changed for users, and call out any new access
   or a raised `engines.orca`.
   ```sh
   gh release create "v$V" --title "v$V" --notes-file notes.md
   ```
6. **Check the listing:** https://orca.dev/plugins/rekanara/git-source-control-orca-plugin. Then run
   `orca plugin install rekanara/git-source-control-orca-plugin@v$V` on a clean Orca and confirm it installs.

## First release only

- The repository must be public, and owned by `rekanara`. The owner becomes the publisher, and
  the plugin id becomes `rekanara.git-source-control`. Don't add a `publisher` field to the manifest.
- Add the topic once: `gh repo edit rekanara/git-source-control-orca-plugin --add-topic orca-plugin`.
- Keep `LICENSE` in the repository, matching `"license"` in the manifest (MIT).
- Don't use the Git logo, or anything else that suggests the Git project, Software Freedom
  Conservancy or Microsoft (VS Code) made or endorse this plugin.
