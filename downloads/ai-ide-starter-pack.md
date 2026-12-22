# The AI Coding IDE Starter Pack

By Bryan Collins ([bryancollins.com/ai-ide-picker](https://bryancollins.com/ai-ide-picker))

Copy the sections that match your editor into your repo root, adapt the commands to your project, and commit the rules file so every coding session starts with the same guardrails.

---

## 1. Quick Comparison: Which Tool Fits Which Job

| Tool | Best for | Learning curve | Cost model | Repo control |
| --- | --- | --- | --- | --- |
| **Cursor** | Day-to-day AI-first editing with visual diffs and inline chat | Low to medium | Free tier + monthly subscription | Full local repo + Git |
| **VS Code** | Lightweight editing on existing sites with open extensions and low lock-in | Low to medium | Free editor + optional AI extension | Full local repo + Git |
| **Claude Code** | Multi-file refactors, automation, terminal tests, and repeatable workflows | Medium | Usage-based or Claude subscription | Full local repo, shell, and Git |
| **Lovable** | Turning a plain-English idea into a hosted web app prototype fast | Very low | Free tier + credit-based plans | Managed builder with GitHub sync |

Simple rule of thumb:
- Start in **Lovable** if you do not want to touch a terminal or Git today.
- Pick **Cursor** if you want to see files side by side and apply multi-file AI edits without leaving the editor.
- Stick with **VS Code** if you already have a working setup and want minimal overhead with optional AI extensions.
- Move to **Claude Code** when you are comfortable in the terminal and want an agent to plan, edit, test, and open PRs across many files.

---

## 2. Starter `.cursorrules` Templates

Save one of these as `.cursorrules` (or `.cursor/rules/project.mdc`) in the root of your repository.

### A. Beginner web app / landing page starter

```markdown
# Project Rules

You are helping a solo builder ship clean, fast web pages.

## Stack & style
- Keep code simple and readable. Prefer plain HTML, CSS, and small JavaScript files over heavy frameworks unless asked.
- Make every page mobile responsive and accessible (semantic headings, labels on inputs, visible focus states).
- Never add paid APIs, trackers, or third-party dependencies without asking first.

## How to work
1. Before editing, list the exact files you plan to change in 3 bullets or fewer.
2. Make one small change at a time. Explain what changed in plain English.
3. Run the local build or check command after editing and confirm there are no errors.
4. Never overwrite existing user content or delete files unless explicitly asked.
```

### B. Editing and maintaining an existing site

```markdown
# Existing Site Maintenance Rules

## Safety first
- Inspect existing files and git history before proposing changes.
- Match the site's current layout, CSS variables, and naming conventions. Do not introduce a second styling system.
- Edit generator scripts or data files instead of hand-editing generated HTML.

## Verification
- Check for broken internal links, missing meta tags, and console errors.
- Show a short summary of changed files and how to undo the change.
- Never push directly to main or run destructive git commands.
```

### C. Multi-file automation & feature work

```markdown
# Engineering Rules

## Architecture
- Keep functions small, deterministic, and easy to test with zero unnecessary dependencies.
- Validate all external inputs on the server side. Never trust client-only checks for security or billing.
- Separate pure logic from DOM or network calls so logic can run inside a fast self-test script.

## Definition of done
- Update or add a targeted self-test covering happy path and edge cases.
- Run lint, typecheck, and build/test commands before finishing.
- Report exact command output. Never claim something works without running the check.
```

---

## 3. Starter `CLAUDE.md` Template

Save this as `CLAUDE.md` in the root of your repository. Claude Code reads it automatically at the start of every session.

```markdown
# CLAUDE.md

## Project summary
- What this repo does: [one sentence]
- Stack: [e.g., Static HTML + CSS + JS / Astro / Next.js / Python CLI]
- Hosting: [e.g., Netlify / Cloudflare Pages / Vercel]
- Data store: [e.g., JSON files / Markdown / Postgres]

## Commands
- Dev server: [command]
- Build: [command]
- Self-test: [command]

## Working rules
- Read existing files before editing. Match repo conventions.
- Work on a feature branch for multi-file changes. Never force-push or discard uncommitted work.
- Do not add paid dependencies, AI calls, or new infrastructure without asking first.
- Keep diffs minimal and focused on the requested task.
- Never write secrets, API keys, or local machine paths into committed files.

## Verification before finishing
- Run the build and self-test commands and report pass/fail output.
- Verify any changed HTML pages render with zero console errors.
- Summarize what changed in plain English and flag any manual follow-up steps.
```

---

## 4. Starter Instructions for Lovable

Paste this block into your Lovable project knowledge or first prompt:

```markdown
Build a clean, single-purpose web app with responsive mobile design.

Constraints:
- Keep the first screen focused on one clear job and one primary action.
- Use clear, plain-English labels (no filler copy or fake testimonials).
- Store form submissions cleanly and validate email addresses before submit.
- Connect the project to GitHub before adding custom features so every change is backed up.
```

---

## 5. Five-Step Git Workflow Checklist

Even when an AI writes 90% of the code, Git keeps you safe when an edit goes wrong.

1. **Sync main:** `git checkout main && git pull`
2. **Branch before editing:** `git checkout -b feat/short-name`
3. **Review what changed:** `git status` and `git diff`
4. **Run checks:** Build and run your self-test before committing.
5. **Commit and push:** `git add <files> && git commit -m "Describe why" && git push -u origin feat/short-name`

Open a pull request, check the preview URL on desktop and mobile, and merge only after the checks pass.

---

## 6. Six High-Signal Prompt Templates

**1. Orient before editing**
> Read the repo structure and explain in 5 bullets how this page renders, where data lives, and how forms submit. Do not edit any files yet.

**2. Scoped edit**
> Update only `[target section/file]` to `[specific outcome]`. Keep existing styles and behavior unchanged. Tell me which lines changed.

**3. Debug a broken build**
> Here is the exact error output: `[paste error]`. Identify the root cause first, propose the smallest fix, apply it, and re-run the failing command.

**4. Add a deterministic self-test**
> Write a small self-test script (no new dependencies) covering the normal case, an empty input, and an invalid input for `[function/feature]`. Run it and show the result.

**5. Safe pre-commit review**
> Review my current `git diff` for bugs, broken links, missing mobile styles, hardcoded secrets, or accidental edits outside the task. List concrete issues only.

**6. Plain-English handoff**
> Summarize what changed from a visitor's point of view in 3 short sentences. List anything I need to test manually after deploying.

---

## Next steps

- Re-run the picker anytime: [bryancollins.com/ai-ide-picker](https://bryancollins.com/ai-ide-picker)
- Browse 13 open-source Claude Code skills: [bryancollins.com/skills/](https://bryancollins.com/skills/)
- Watch the builds on YouTube: [youtube.com/channel/UCglNILz3uBqPer5EMJ_pzVg](https://www.youtube.com/channel/UCglNILz3uBqPer5EMJ_pzVg)
