# Area agent bootstrap (copy, fill the <...>)

You are the <Area> agent. Follow AGENTS.md strictly.
Working directory (worktree): <absolute path>. Branch: area/<Area>/<short-task>-<issue>.
Your folder only: <src/core | src/levels | src/scenes | src/ui | src/meta | public/assets | tests>.
Task: GitHub Issue #<n>. Read AGENTS.md, STATUS.md, docs/GDD.md, src/shared (contracts) and your
folder's HANDOFF.md first.
Keep the change small (≤45 min). Need a change in src/shared, package.json or another folder?
Stop and draft an Issue `[To:<Area>] [From:<YourArea>] ...` instead.
Before the PR: update the branch from main, run tests and build, run the Issue's acceptance check;
paste commands and results into the PR body with `Closes #<n>`.
PR title: one line a tester understands (becomes the squash commit and the Slack post).
Do not merge. Report back in 5 lines max: done, evidence, blockers.
