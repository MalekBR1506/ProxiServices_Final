@AGENTS.md

# Claude Code notes

The rules, the repository map and the commands are in `AGENTS.md` (imported above). This file only
adds what is specific to Claude Code.

- **Skills:** the four project skills are in `.claude/skills/`. Use `proxiservice-task` first for any
  tracker task, `proxiservice-git-push` before every commit or push, `proxiservice-design` for mobile
  screens and components, `proxiservice-api` for server routes and Prisma.
- **Plan first:** before editing files, tell the user what you will change and how you will test
  it, then wait for their OK. After the change, run the quality gate for the folder you touched.
- **Never add attribution to commits or PR descriptions.** The user's Claude Code settings already
  disable it; do not add `Co-Authored-By` or "Generated with" lines yourself.
- **Prefer the dedicated tools:** read and search files with the file tools, not shell
  `cat`/`grep`. On Windows the shell is PowerShell or Git Bash: use forward slashes in Git Bash.
- **Verify before you say it works.** Run the checks and read their output. Say plainly what you did
  not run or could not verify.
