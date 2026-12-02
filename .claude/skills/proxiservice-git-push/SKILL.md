---
name: proxiservice-git-push
description: The ProxiService git workflow, covering branch names, Conventional Commits, the commit hooks, pushing after every commit, Draft PRs and their titles, rebasing on develop, and what is never allowed (no push to main or develop, no AI attribution, no .env). Use before any git commit, push, rebase or gh pr command.
---

# Git, commits and pull requests

Full rules are in `CONTRIBUTING.md`. This is the checklist.

## Branches

- `main` is for releases, `develop` is the integration branch and the default branch.
- One branch per task from the latest `develop`: `feature/`, `fix/`, `chore/`, `docs/` or `test/`
  plus a short name.

```bash
git checkout develop && git pull
git checkout -b feature/provider-search
```

- **Never push to `main` or `develop`.** GitHub rejects it. Never force-push someone else's branch.

## Commits

- Conventional Commits: `type(scope): short summary`, lower case, no final dot. Types: `feat`, `fix`,
  `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- One logical change per commit. **Push after every commit.**
- Before committing: `git status`, then `git add <only this step's files>`. Never `git add .`
  blindly and never a `.env` file. No stray `console.log`.
- A `commit-msg` hook removes AI attribution lines and rejects a bad format. It is active only if
  `npm install` was run at the repo root. If a commit is rejected, read the message and fix it.
- **No AI attribution, from any tool:** no `Co-authored-by` line for an AI, no `Claude-Session`,
  `Made-with` or `Generated with ...` line, no `git commit --trailer`. Read the message before the
  user confirms the commit. Co-authors who are real people stay.

## Pull requests

1. First push of a branch: `git push -u origin <branch>`, then open a **Draft PR**:

   ```bash
   gh pr create --base develop --head <branch> --draft --title "[M2] Short title" --body "Tracker task M2."
   ```

   The title starts with the tracker ID of the task's owner (`[M2]`, `[R1]`, `[I1]`). The body
   follows the PR template and never contains AI attribution.

2. Later pushes: `git push`. Verify with `git status -sb`: it must show no `[ahead N]`.
3. Check CI: `gh pr checks`. If it is red, read `gh run view --log-failed`, fix it in a new commit,
   and push again.
4. When the task is done and CI is green: `gh pr ready`, then request the reviewer
   (rotation: Malek's PRs go to Rania, Rania's to Imen, Imen's to Malek).
5. **Merge with a merge commit.** No squash, no rebase-merge. Nobody merges their own PR without
   an approval.

## Update your branch on develop

```bash
git fetch origin
git rebase origin/develop
```

Conflict: fix the files, `git add <file>`, `git rebase --continue`. Not sure: `git rebase --abort`.
Run the checks again, then `git push --force-with-lease`. **Only on your own task branch.**
Push rejected with "fetch first": `git pull --rebase origin <branch>`, then push again.
