# Git Source Control for Orca

VS Code-style **Source Control** for Orca folder workspaces that hold more than one Git repository.
Open a folder in Orca and the **Repositories** panel lists every Git repository inside it, laid out
like VS Code's Source Control view: one row per repository with its branch, sync button, Commit,
Refresh and a `⋯` menu, then the commit message box and the Staged Changes / Changes lists.

## What you can do

- **Repository row:** click the branch to *Checkout to…* (branches, remote branches, tags, or a new
  branch); sync (`pull` then `push`, with ↓/↑ counts) or *Publish Branch* when there is no upstream; Commit; Refresh.
- **Commit box:** ⌘/Ctrl+Enter commits. With nothing staged it offers to commit everything. The
  dropdown has *Commit (Amend)*, *Commit & Push* and *Commit & Sync*.
- **Files:** click a file to see its diff; hover for Open File (in an Orca editor tab), Stage, Unstage and Discard. Each hunk in the
  diff has its own Stage / Discard (or Unstage) buttons, and the diff stays open as you go. The group headers
  have Stage All, Unstage All and Discard All. Merge conflicts get their own group, where each file
  (or the whole group) can be settled with *Accept Current* or *Accept Incoming*, which takes that
  side's whole file and stages it.
- **Change counts:** each repository row shows how many files changed, and the top line shows the total.
- **Merge and rebase:** a banner while either is stopped, with *Abort*, and *Continue* for a rebase.
- **`⋯` menu**, grouped like VS Code:
  - Pull, Push, Clone, Checkout to…, Fetch, Add Co-authors…
  - **Commit**: Commit, Commit Staged, Commit All, Undo Last Commit, Abort Rebase, Commit Staged/All (Amend), Commit & Push, Commit & Sync
  - **Changes**: Stage All, Unstage All, Discard All
  - **Pull, Push**: Sync, Pull, Pull (Rebase), Pull from…, Push, Push to…, Push (Force, `--force-with-lease`), Fetch, Fetch (Prune), Fetch From All Remotes
  - **Branch**: Merge…, Rebase Branch…, Create Branch…, Create Branch From…, Rename Branch…, Delete Branch…, Delete Remote Branch…, Publish Branch…
  - **Remote**: Add Remote…, Remove Remote…
  - **Stash**: Stash, Stash (Include Untracked), Stash Staged, Apply/Pop Latest Stash, Apply/Pop Stash…, Drop Stash…, Drop All Stashes…
  - **Tags**: Create Tag…, Delete Tag…, Delete Remote Tag…, Push Tags
  - Show Commit History (last 50 commits), Show Git Output (every command the plugin ran)
- **Top bar:** Clone Repository… (into the opened folder), Show Only Repositories With Changes,
  Collapse All, Refresh. With two or more repositories a filter box matches names and branches.

The panel re-checks expanded repositories every 5 seconds while it is visible, so changes made by
agents show up on their own. Collapsed repositories are re-checked every 30 seconds, and right away
when you expand them, so a folder with many large repositories stays light.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Repository scan depth | 3 | How many folder levels below the opened folder to search. `node_modules`, build folders, hidden and symlinked folders are skipped. At most 50 repositories. |

## Safety

The worker runs `git` with fixed argument lists through `spawn`, never a shell. The panel can only
name an action, a repository found in the last scan, paths inside that repository, and branch, tag,
remote and stash names that are checked with git (`check-ref-format`, `show-ref`) before use.
URLs that start with `-` or use the `ext::`/`fd::` transports are refused.
Git never prompts (`GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true`), so a push or pull that needs a
password fails with an error instead of hanging. Destructive actions ask first.
Workspaces on SSH or remote hosts are not supported.

Access: `workspace:read` to find the focused folder, `settings:own` for the scan depth, and
`workspace:write` only so *Open File* can call Orca's `editor.open` for a file inside that folder.

## Develop

```sh
node --test worker/main.test.mjs
orca plugin validate .
orca plugin dev load .        # rerun with the --approve <fingerprint> it prints
orca plugin dev request . scm.status
```
