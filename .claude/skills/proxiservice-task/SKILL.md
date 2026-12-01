---
name: proxiservice-task
description: How to carry out a ProxiService tracker task or step from start to finish (read, plan, wait for OK, implement, run the checks, commit, push, stop). Use when the user pastes a task or step prompt, says "do step N", starts a new task, or asks how to finish one.
---

# Do a tracker task

A tracker task (for example `M2`, `R1`, `I1`) is split into numbered steps. Each step is one or more
small commits, each pushed. Do **one step at a time** and stop when it is pushed.

## 1. Before you change anything

1. `git config user.email` must be the email of the user's GitHub account, and `gh auth status`
   must show they are logged in. If not, help fix it. Do not guess.
2. Get the task branch: `git checkout <branch> && git pull`, or create it from the latest `develop`
   (see `proxiservice-git-push`). `git status` must be clean. If it is not, show it and ask.
3. Read `AGENTS.md`, the files you will touch, and the skills that apply
   (`proxiservice-design` for UI, `proxiservice-api` for routes and the database). Reuse the helpers
   that exist (`server/lib/prisma.ts`, `server/lib/auth`, `mobile/src/components/ui`, ...). Check a
   file exists before you rely on it: some folders are still planned.
4. **Tell the user in a few lines** which files you will create or change and how you will test
   them. **Wait for their OK.** If something is unclear, ask.

## 2. Implement and check

- Do only this step. Need something from a teammate's area? Say so, do not rewrite their code.
- Run the quality gate of every folder you changed and fix each error:
  - `server/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
  - `mobile/`: `npx expo lint`, `npx tsc --noEmit`, `npm test`, `npx expo-doctor`
- New logic (validation, permissions, calculations) gets a test.
- A screen changed: run `npx expo start`, tell the user exactly what to open in Expo Go and what they
  should see (also dark mode, and Arabic if there is text), and **wait for their confirmation**.
- An API route changed: give the exact `curl` command and the expected answer, and wait.
- A check that fails twice in a row: **stop**, explain what fails, what you tried, what you suggest.

## 3. Commit and push

Follow `proxiservice-git-push`: show `git status`, add only this step's files, commit with the
step's message, push, and verify the branch is in sync. **The step only counts when it is on GitHub.**
Check the CI result of the PR and fix it in a new commit if it is red.

## 4. Finish

Tell the user the step is done, which tracker step to tick, and the next step. Then **stop**: do not
start the next step. On the last step of a task: mark the PR ready, add the reviewer, and give the
user a short hand-off report (what you did and why, files and routes, database changes, how to test,
known issues, commits, branch and PR).

## Never

- Add AI attribution to a commit or PR description.
- Push to `main` or `develop`, or push `.env`, secrets or failing code.
- Skip a check, or use `@ts-ignore`, `eslint-disable` or skipped tests to make one pass.
