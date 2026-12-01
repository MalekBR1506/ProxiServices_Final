# Contributing to ProxiService

Three people work on this repo: Malek, Rania and Imen. These rules keep `develop` working and the
history readable. Read them once, then follow them on every task.

## 1. Set up your laptop (once)

1. **Node 24 LTS.** `nvm use` (or nvm-windows) reads the version from `.nvmrc`. Check `node -v`
   shows `v24`.
2. **Clone the repo** and run `npm install` **at the repo root**. This activates the git hooks
   (husky). Without it, nothing checks your commit messages. Then run `npm ci` in `mobile/` and in
   `server/`.
3. **Environment files.** Copy `server/.env.example` to `server/.env` and `mobile/.env.example` to
   `mobile/.env`, then fill them in. **Never commit a `.env` file or a key.**
4. **Turn off AI co-authors in your tools.** Only Malek, Rania and Imen may appear as contributors on
   GitHub, and AI tools add themselves as co-authors by default. Do the steps in the red box at the
   top of the tracker ("Do this first: turn off AI co-authors in your tools") for Claude Code,
   VS Code + Copilot and Cursor, then **tick it in the tracker once done**.
5. How to run the server and the app: see the [README](README.md).

## 2. Branches

- `main`: releases only.
- `develop`: integration branch and the default branch.
- **One branch per task**, created from the latest `develop`, named by the kind of work:
  `feature/`, `fix/`, `chore/`, `docs/` or `test/`, then a short name. For example
  `feature/provider-search`, `fix/login-keyboard`, `chore/ci-setup`, `docs/initial-design`.
- **Nobody pushes to `main` or `develop`**, not even you. GitHub rejects it. Everything goes through
  a pull request.

```bash
git checkout develop && git pull
git checkout -b feature/provider-search
```

## 3. Commits

We use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): short summary`.
The scope is optional. Write the summary in lower case, without a final dot.

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

```
feat(api): add health route
fix(mobile): keep the keyboard from covering the login button
docs(readme): add project description
test(server): cover the booking overlap rule
chore: add gitignore and env examples
ci: add mobile lint, typecheck, test and expo doctor jobs
```

- **One tracker step = one or more small commits, each pushed.** One logical change per commit, and
  **push after every commit**, so your work is always on GitHub.
- Run the quality gate (section 5) before you push.
- A `commit-msg` hook checks the format and rejects a bad message. If your commit is rejected, read
  the message, fix it and commit again.

### No AI attribution

No commit message and no PR description may contain a `Co-authored-by` line for an AI tool, a
`Claude-Session`, `Made-with` or `Generated with ...` line, and never use `git commit --trailer`.

- The `commit-msg` hook removes these lines automatically (`scripts/strip-ai-trailers.mjs`), and the
  CI job `no-ai-coauthors` fails the PR if one gets through (for example from a laptop where the
  hook did not run).
- **Read the message before you confirm a commit.** Co-authors who are real people stay.
- Use AI inside your editor only; you make the commits. **Do not** use cloud agents that commit as
  a bot (the Copilot coding agent on issues, Cursor cloud or background agents): their commits cannot
  carry your name.

## 4. Pull requests

1. **Push your branch and open a Draft PR on your first push**:

   ```bash
   git push -u origin feature/provider-search
   gh pr create --base develop --draft --title "[M3] Provider search" --body "Tracker task M3."
   ```

   The title starts with the **tracker ID of the task's owner**: `[M2]`, `[R1]`, `[I1]`... The body
   follows the PR template (`Closes #<issue>`, what it does, how to test, checklist).

2. Keep pushing commits to the same branch. CI runs on every push.
3. When the task is done and CI is green, click **Ready for review** (`gh pr ready`).
4. Fix the review comments with new commits, and answer each comment.
5. After approval, the author merges (see section 6).

Never put an AI attribution line in the PR description.

## 5. Quality gate and CI

Run these before every push. CI runs the same checks:

```bash
# server/
npm run lint && npm run typecheck && npm test && npm run build && npm run format:check

# mobile/
npx expo lint && npx tsc --noEmit && npm test && npx expo-doctor && npm run format:check
```

`npm run format` fixes the formatting. The CI jobs are `server` and `mobile` (each runs only when its
folder changed), `no-ai-coauthors` and `skills-in-sync` (both always run) and `changes` (finds the
changed folders). All of them must be green before a PR is merged. Never use `@ts-ignore`,
`eslint-disable` or skipped tests to make a check pass.

If you edit a skill in `.claude/skills/`, run `bash scripts/sync-skills.sh` to update the copies for
Copilot and Cursor (`.github/skills/`, `.cursor/skills/`). `skills-in-sync` fails if you forget.

## 6. Reviews and merging

**Review rotation**: Malek's PRs are reviewed by Rania, Rania's PRs by Imen, Imen's PRs by Malek.

- A PR needs **1 approval** before it can be merged. The rule also applies to the repo owner, so
  nobody merges their own PR without a review.
- Review promptly. Look at the code, run it in Expo Go or with `curl`, and check the checklist in
  the PR.
- **Merge with a merge commit.** No squash and no rebase-merge: we keep each small commit in the
  history. The head branch is deleted after the merge.

## 7. Update your branch on develop

When `develop` moved and your PR shows a conflict (or you want the latest code), **rebase your own
branch**:

```bash
git fetch origin
git rebase origin/develop
```

If git reports a conflict:

1. Open the files marked `<<<<<<<`, keep the right code (usually both sides), and remove the markers.
2. `git add <file>` and then `git rebase --continue`. Repeat until it finishes.
3. Not sure? `git rebase --abort` puts everything back, and you can ask for help.
4. Run the quality gate again.

Then push. A rebase rewrites your commits, so a normal push is refused; use:

```bash
git push --force-with-lease
```

**Only force-push your own task branch.** Never force-push `develop`, `main` or someone else's
branch. If you are unsure, ask first.

## 8. Never commit secrets

`.env` files, API keys, tokens and passwords never go into git, not even in a test or a comment. Use
the `.env.example` files for variable names with fake values. If you committed a secret by mistake,
tell the team right away: removing it from the next commit is not enough, the key must be replaced.
