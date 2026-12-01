# Git Source Control for Orca

Andrey's fork of [rekanara/git-source-control-orca-plugin](https://github.com/rekanara/git-source-control-orca-plugin),
based on upstream commit `8354a93f49e7914b0e8a6534f2a616fce5a4c206`.
This candidate preserves the existing per-hunk staging UI and fixes audited filename, path,
Git-inspection and commit-message handling issues. It has not yet been installed or accepted in a live Orca session.

VS Code-style **Source Control** for Orca folder workspaces that hold more than one Git repository.
Open a folder in Orca and the **Repositories** panel lists every Git repository inside it, laid out
like VS Code's Source Control view: one row per repository with its branch, sync button, Commit,
Refresh and a `⋯` menu, then the commit message box and the Staged Changes / Changes lists.

![Git Source Control](assets/cover.png)

## What you can do

- **Repository row:** click the branch to *Checkout to…* (branches, remote branches, tags, or a new
  branch); sync (`pull` then `push`, with ↓/↑ counts) or *Publish Branch* when there is no upstream;
  Commit; Refresh. The number is how many files changed.
- **Commit box:** ⌘/Ctrl+Enter commits. With nothing staged it offers to commit everything. The
  dropdown has *Commit (Amend)*, *Commit & Push* and *Commit & Sync*. The ✨ button asks an agent to
  write the message (see below).
- **Files:** click a file to see its diff. Hover for Open File (in an Orca editor tab), Add to
  .gitignore (untracked files), Stage, Unstage and Discard. ⌘/Ctrl+click and Shift+click select
  several files, and the row buttons then act on all of them (Esc clears the selection).
  Right-click a file for File History, Blame and Copy Relative Path.
- **Hunks:** each hunk in a tracked file's diff has its own Stage / Discard (or Unstage) buttons,
  and the diff stays open as you go. Only that section changes in the index; the other sections
  stay unstaged. Arbitrary line selection within a hunk and partial staging of untracked files
  are not currently supported.
- **Conflicts:** Merge Changes get their own group, where each file (or the whole group) can be
  settled with *Accept Current* or *Accept Incoming*, which takes that side's whole file and stages
  it. A banner shows while a merge, rebase, cherry-pick or revert is stopped, with *Abort*, and
  *Continue* where git has one.
- **History:** *Show Commit History* lists the last 50 commits. Click one for its message, author
  and changed files, then click a file for its diff in that commit. Each commit's `⋯` has Copy
  Commit Hash / Message, Checkout (Detached), Create Branch From Commit…, Cherry-pick, Revert, and
  Reset Current Branch to Here (soft or mixed).
- **`⋯` menu**, grouped like VS Code:
  - Pull, Push, Clone, Checkout to…, Fetch, Add Co-authors…
  - **Commit**: Commit, Commit Staged, Commit All, Undo Last Commit, Abort Rebase, Commit Staged/All (Amend), Commit & Push, Commit & Sync
  - **Changes**: Stage All, Unstage All, Discard All
  - **Pull, Push**: Sync, Pull, Pull (Rebase), Pull from…, Push, Push to…, Push (Force, `--force-with-lease`), Fetch, Fetch (Prune), Fetch From All Remotes
  - **Branch**: Merge…, Rebase Branch…, Create Branch…, Create Branch From…, Rename Branch…, Delete Branch…, Delete Remote Branch…, Publish Branch…
  - **Remote**: Add Remote…, Remove Remote…
  - **Stash**: Stash, Stash (Include Untracked), Stash Staged, Apply/Pop Latest Stash, Apply/Pop Stash…, Drop Stash…, Drop All Stashes…
  - **Tags**: Create Tag…, Delete Tag…, Delete Remote Tag…, Push Tags
  - Show Commit History, Show Git Output (every command the plugin ran)
- **Top bar:** Clone Repository… (into the opened folder), Show Only Repositories With Changes,
  Collapse All, Refresh. With two or more repositories a filter box matches names and branches.
  The top line shows the total number of changes and how many agents are working.
- **Status bar:** the branch (one repository) or the number of repositories, with the change count
  and ↓/↑. It turns to a warning while there are conflicts. Click it for one line per repository.

The panel re-checks expanded repositories every 5 seconds while it is visible, so changes made by
agents show up on their own. Collapsed repositories are re-checked every 30 seconds, and right away
when you expand them. When an agent in this workspace stops working, the panel re-checks at once.

### Agents

- While an agent in this workspace is working, *Commit* asks before committing, because the agent
  may still change files.
- The ✨ button starts the agent from the *Agent for commit messages* setting in a new terminal of
  this workspace. The agent writes only a message file inside `.git`; the panel puts the message in
  the commit box for you to review and commit. It never commits, stages or pushes for you. Click ✨
  again to stop waiting.

## Screenshots

| | |
| --- | --- |
| ![Repositories](assets/screenshots/1-repositories.png) | ![⋯ menu](assets/screenshots/2-menu.png) |
| ![History](assets/screenshots/3-history.png) | ![Blame](assets/screenshots/4-blame.png) |
| ![Agents](assets/screenshots/5-agents.png) | |

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Repository scan depth | 3 | How many folder levels below the opened folder to search. `node_modules`, build folders, hidden and symlinked folders are skipped. At most 50 repositories. |
| Auto fetch (minutes) | 0 (off) | Fetch every repository that has a remote this often while the panel is open, so incoming commits show up. |
| Agent for commit messages | Claude Code | The agent the ✨ button starts. |

## Access

| Capability | Why |
| --- | --- |
| `workspace:read` | Find the focused folder. |
| `workspace:write` | Only Open File, through Orca's `editor.open`, for a file inside that folder. |
| `agent:read` | Count working agents and re-check Git when one stops. |
| `agent:launch` | Only the ✨ button, which starts the chosen agent with a fixed prompt. |
| `settings:own` | The settings above. |

## Safety

The fork treats selected filenames as literal Git pathspecs, rejects directory-symlink traversal
outside the repository, disables fsmonitor callbacks and external/textconv diff programs during
inspection, and rejects credential-bearing HTTP URLs and custom Git helper transports. URL
credentials are redacted from the command-output view. The AI helper receives paths as JSON data
rather than interpolated shell examples; message reads require an outstanding generation request
and reject symlinks, hardlinks and oversized files.

This is still a full-access Node worker, not a sandbox. Git filters, ordinary hooks and credential
helpers remain normal Git execution boundaries where applicable. Use trusted local Git metadata;
do not open repositories carrying an untrusted `.git` directory. A coding agent's prompt is not
an enforced filesystem permission boundary. Adopt an exact reviewed commit of this fork rather
than a moving upstream version or branch, and review changes before updating it.

The worker runs `git` with fixed argument lists through `spawn`, never a shell. The panel can only
name an action, a repository found in the last scan, paths inside that repository, and branch, tag,
remote, stash and commit names that are checked with git (`check-ref-format`, `show-ref`,
`rev-parse --verify`) before use. URLs that start with `-` or use the `ext::`/`fd::` transports are
refused. Git never prompts (`GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true`), so a push or pull that
needs a password fails with an error instead of hanging. Destructive actions ask first; there is no
hard reset, and force push uses `--force-with-lease`. A hunk is staged or discarded only if its text
still matches the current diff. Workspaces on SSH or remote hosts are not supported.

## Develop

```sh
node --test worker/*.test.mjs
orca plugin validate .
orca plugin dev load .        # rerun with the --approve <fingerprint> it prints
orca plugin dev request . scm.status
```

See [AGENTS.md](AGENTS.md) for the rules and the release checklist.
