#!/usr/bin/env python3
"""Build the bryancollins.com hub pages from data/.

Generates: index.html, videos.html, projects.html, books.html, work/index.html,
skills/index.html and one skills/<name>.html per skill.

Inputs (all committed, so a build needs nothing outside this repo):
  data/hub.json         profile, projects, books, work history (hand-edited)
  data/work-proof.json  role-matched employer proof tracks (hand-edited)
  data/videos.json      YouTube snapshot (refresh with --videos-from)
  data/skills.json      agent-skills snapshot (refresh with --skills-from)

Refresh the snapshots, then build:
  python3 scripts/build-hub.py \
      --videos-from ~/src/youtube-cli/data/dump-YYYY-MM-DD.json \
      --skills-from /path/to/clone/of/agent-skills
  python3 scripts/build-hub.py            # build from the snapshots only

Stdlib only. Netlify has no build step, so commit the generated HTML.
"""
import argparse
import datetime as dt
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SITE = "https://bryancollins.com"
SKILLS_REPO = "bryancollins99/agent-skills"

# Never let these reach a public page (private infra, local paths).
LEAK_PATTERNS = [r"/Users/", r"~/src", r"The-Flash-Report(?!/ai-model-deprecation-check\b)", r"\.claude/(?!commands)"]


def esc(s):
    return html.escape(str(s), quote=True)


# ---------------------------------------------------------------- snapshots

def iso_seconds(d):
    m = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d or "")
    if not m:
        return 0
    h, mi, s = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + s


def refresh_videos(dump_path):
    vids = json.load(open(dump_path))
    keep = []
    for v in vids:
        if v.get("privacy") != "public":
            continue
        secs = iso_seconds(v.get("duration"))
        if secs <= 60:  # Shorts
            continue
        keep.append({
            "id": v["id"],
            "title": v["title"].strip(),
            "published": v["published"][:10],
            "views": int(v.get("views") or 0),
            "minutes": round(secs / 60),
        })
    keep.sort(key=lambda v: v["published"], reverse=True)
    out = {"source": Path(dump_path).name, "count": len(keep), "videos": keep}
    (DATA / "videos.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"videos.json: {len(keep)} public long-form videos from {Path(dump_path).name}")


def refresh_skills(clone):
    clone = Path(clone)
    readme = (clone / "README.md").read_text()
    # README layout: **Group** lines, then ### `/name` blocks of prose.
    skills, group = [], None
    body = readme.split("## The skills", 1)[1].split("\n## ", 1)[0]
    cur = None
    for line in body.splitlines():
        g = re.fullmatch(r"\*\*(.+)\*\*", line.strip())
        h = re.fullmatch(r"### `/([a-z0-9-]+)`", line.strip())
        if g:
            group = g.group(1)
            cur = None
        elif h:
            cur = {"name": h.group(1), "group": group, "blurb": []}
            skills.append(cur)
        elif cur is not None:
            cur["blurb"].append(line)
    for s in skills:
        s["blurb"] = "\n".join(s["blurb"]).strip()
        f = clone / "skills" / f"{s['name']}.md"
        if not f.exists():
            sys.exit(f"README lists /{s['name']} but {f} is missing")
        s["body"] = f.read_text()
    listed = {s["name"] for s in skills}
    unlisted = sorted(p.stem for p in (clone / "skills").glob("*.md") if p.stem not in listed)
    if unlisted:
        print(f"warning: skills not in README, skipped: {', '.join(unlisted)}")
    out = {"repo": SKILLS_REPO, "snapshot": dt.date.today().isoformat(), "skills": skills}
    (DATA / "skills.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"skills.json: {len(skills)} skills")


# ---------------------------------------------------------------- markdown

def md_inline(s):
    codes = []

    def stash(m):
        codes.append(f"<code>{esc(m.group(1))}</code>")
        return f"\x00{len(codes) - 1}\x00"

    p = esc(re.sub(r"`([^`]+)`", stash, s))
    p = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", r'<a href="\2">\1</a>', p)
    p = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", p)
    p = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"<em>\1</em>", p)
    return re.sub(r"\x00(\d+)\x00", lambda m: codes[int(m.group(1))], p)


def md(text, shift=0):
    """Small Markdown subset: headings, paragraphs, lists, fences, tables."""
    lines = text.splitlines()
    out, i, para = [], 0, []

    def flush():
        if para:
            out.append(f"<p>{md_inline(' '.join(para))}</p>")
            para.clear()

    while i < len(lines):
        ln = lines[i]
        st = ln.strip()
        if st.startswith("```"):
            flush()
            i += 1
            code = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            out.append(f"<pre><code>{esc(chr(10).join(code))}</code></pre>")
        elif re.match(r"#{1,6} ", st):
            flush()
            n = min(6, len(st.split(" ")[0]) + shift)
            out.append(f"<h{n}>{md_inline(st.lstrip('#').strip())}</h{n}>")
        elif re.match(r"([-*]|\d+\.) ", st):
            flush()
            tag = "ol" if st[0].isdigit() else "ul"
            start = f' start="{st.split(".")[0]}"' if tag == "ol" and not st.startswith("1.") else ""
            items = []
            while i < len(lines) and lines[i].strip():
                s2 = lines[i].strip()
                if re.match(r"([-*]|\d+\.) ", s2):
                    items.append(re.sub(r"^([-*]|\d+\.) ", "", s2))
                elif items:
                    items[-1] += " " + s2
                i += 1
            out.append(f"<{tag}{start}>" + "".join(f"<li>{md_inline(x)}</li>" for x in items) + f"</{tag}>")
            continue
        elif st.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{2,}:?", c) for c in cells):
                    rows.append(cells)
                i += 1
            if rows:
                head = "".join(f"<th>{md_inline(c)}</th>" for c in rows[0])
                body = "".join("<tr>" + "".join(f"<td>{md_inline(c)}</td>" for c in r) + "</tr>" for r in rows[1:])
                out.append(f'<div class="table"><table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>')
            continue
        elif st.startswith(">"):
            flush()
            q = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q.append(lines[i].strip().lstrip(">").strip())
                i += 1
            out.append(f"<blockquote>{md_inline(' '.join(q))}</blockquote>")
            continue
        elif not st:
            flush()
        else:
            para.append(st)
        i += 1
    flush()
    return "\n".join(out)


def first_sentence(s):
    s = re.sub(r"\s+", " ", re.sub(r"[`*]", "", s)).strip()
    m = re.match(r"(.+?[.!?])(\s|$)", s)
    return m.group(1) if m else s


# ---------------------------------------------------------------- layout

ANALYTICS = """    <script async src="https://stats.bryancollins.com/js/pa-bvsz2TfQenbKYMWpBJ7eS.js"></script>
    <script>
      window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)},plausible.init=plausible.init||function(i){plausible.o=i||{}};
      plausible.init()
    </script>
    <script defer src="/resources/analytics.js"></script>"""

NAV = [("/videos", "Videos"), ("/projects", "Projects"), ("/skills/", "Skills"),
       ("/books", "Books"), ("/work/", "Work"), ("/#newsletter", "Newsletter")]


def page(path, title, desc, body, hub, jsonld=None, depth=0, extra_scripts=None):
    canon = SITE + path
    nav = "".join(f'<a href="{h}">{t}</a>' for h, t in NAV)
    ld_items = jsonld if isinstance(jsonld, list) else ([jsonld] if jsonld else [])
    ld = "".join(f'\n    <script type="application/ld+json">{json.dumps(item, ensure_ascii=False)}</script>' for item in ld_items)
    scripts_html = "".join(f'\n    <script defer src="{esc(src)}"></script>' for src in (extra_scripts or []))
    L = hub["links"]
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{esc(title)}</title>
    <meta name="description" content="{esc(desc)}">
    <meta name="author" content="Bryan Collins">
    <link rel="canonical" href="{canon}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="{canon}">
    <meta property="og:title" content="{esc(title)}">
    <meta property="og:description" content="{esc(desc)}">
    <meta property="og:image" content="{SITE}/resources/bryan-collins.jpeg">
    <meta name="twitter:card" content="summary">
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="#fdfdfc">
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#121211">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="stylesheet" href="/assets/hub.css">
{ANALYTICS}{ld}{scripts_html}
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="site-header">
    <a class="brand" href="/">Bryan Collins</a>
    <nav aria-label="Main">{nav}</nav>
</header>
<main id="content">
{body}
</main>
<footer class="site-footer">
    <p><a href="{L['youtube']}">YouTube</a> · <a href="{L['github']}">GitHub</a> · <a href="{L['linkedin']}">LinkedIn</a> · <a href="{L['substack']}">Substack</a> · <a href="/products">Products</a> · <a href="/mba-frameworks">Strategy tools</a> · <a href="/contact">Contact</a></p>
    <p class="muted">© {dt.date.today().year} Bryan Collins · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
</footer>
</body>
</html>
"""


# Posts to netlify/functions/subscribe.mjs (Resend). Plain HTML POST, works without JS;
# resources/subscribe.js only stamps `elapsed` for the bot time-trap. `website` is the honeypot.
HONEYPOT = ('<div style="position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden;" aria-hidden="true">'
            '<label>Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>')


def newsletter(hub, heading="Newsletter"):
    return f"""<section id="newsletter" class="newsletter-band"><div class="newsletter">
    <div><h2>{esc(heading)}</h2>
    <p>What I'm building with AI coding agents, what broke, and what I'd do differently. Straight to your inbox.</p></div>
    <div>
    <form class="bc-subscribe signup" action="/.netlify/functions/subscribe" method="post">
        <input type="hidden" name="lane" value="hub">
        <input type="hidden" name="elapsed" value="">
        {HONEYPOT}
        <div class="signup-fields">
            <label class="sr" for="nl-email">Email address</label>
            <input id="nl-email" name="email" type="email" placeholder="Email address" autocomplete="email" required>
            <button type="submit"><span>Subscribe</span></button>
        </div>
    </form>
    <script defer src="/resources/subscribe.js"></script>
    <p class="muted small">Unsubscribe any time. Or read <a href="{hub['links']['newsletter']}">past issues</a>.</p>
</div></div>
</section>"""


def video_card(v):
    return f"""<li class="video">
        <a href="https://www.youtube.com/watch?v={esc(v['id'])}">
            <img src="https://i.ytimg.com/vi/{esc(v['id'])}/mqdefault.jpg" alt="" width="320" height="180" loading="lazy">
            <span class="vtitle">{esc(v['title'])}</span>
            <span class="meta">{fmt_date(v['published'])} · {v['minutes']} min</span>
        </a>
    </li>"""


def fmt_date(iso):
    d = dt.date.fromisoformat(iso)
    return d.strftime("%-d %b %Y")


def project_list(groups):
    out = []
    for g in groups:
        rows = "".join(
            f'<li class="card"><h3><a href="{esc(p["url"])}">{esc(p["name"])}</a></h3><span class="host">{esc(re.sub(r"^https?://", "", p["url"]))}</span><p>{esc(p["desc"])}</p><a class="more" href="{esc(p["url"])}">Visit site</a></li>'
            for p in g["items"])
        out.append(f'<p class="group-title">{esc(g["group"])}</p><ul class="grid">{rows}</ul>')
    return "\n".join(out)


# ---------------------------------------------------------------- pages

def build_index(hub, videos, skills):
    latest = videos[:6]
    intro = "".join(f"<p>{esc(p)}</p>" for p in hub["intro"])
    sk = "".join(
        f'<li class="card skill-card"><h3><a href="/skills/{esc(s["name"])}">/{esc(s["name"])}</a></h3><p>{esc(first_sentence(s["blurb"]))}</p><a class="more internal" href="/skills/{esc(s["name"])}">Read and install</a></li>'
        for s in skills[:6])
    books = "".join(f'<li class="card"><span class="tag">{"USA Today bestseller" if i == 0 else "Book"}</span><h3>{esc(b["title"])}</h3><p>{esc(b["desc"])}</p><a class="more" href="{esc(b["payhip"])}">Buy direct</a></li>' for i, b in enumerate(hub["books"][:3]))
    tools = "".join(f'<li class="card"><h3><a href="{esc(t["url"])}">{esc(t["name"])}</a></h3><p>{esc(t["desc"])}</p><a class="more internal" href="{esc(t["url"])}">Take a look</a></li>' for t in hub["tools"])
    body = f"""<section class="hero"><div class="hero-inner">
    <img class="avatar" src="/resources/bryan-collins-320.jpg" alt="Bryan Collins" width="132" height="132">
    <div>
    <h1>{esc(hub['tagline'])}</h1>
    {intro}
    <div class="actions"><a class="btn btn-primary" href="#newsletter">Join the newsletter</a><a class="btn btn-ghost" href="{hub['links']['youtube']}">Watch on YouTube</a><a class="btn btn-ghost" href="/work/">Proof of work</a></div>
    </div>
</div></section>

<section class="block">
    <div class="block-head"><h2>Latest videos</h2><a href="/videos">All videos</a></div>
    <ul class="videos">
    {''.join(video_card(v) for v in latest)}
    </ul>
</section>

<section class="block">
    <div class="block-head"><h2>What I run</h2><a href="/projects">All projects</a></div>
    {project_list(hub['projects'][:1])}
</section>

<section class="block">
    <div class="block-head"><h2>Agent skills</h2><a href="/skills/">All {len(skills)} skills</a></div>
    <p class="sub">The workflows I run Claude Code with every day, published as plain Markdown. MIT licensed, <a href="{hub['links']['skills_repo']}">on GitHub</a>.</p>
    <ul class="grid">{sk}</ul>
</section>

<section class="block">
    <div class="block-head"><h2>Tools and products</h2><a href="/products">All products</a></div>
    <ul class="grid">{tools}</ul>
</section>

<section class="block">
    <div class="block-head"><h2>Books</h2><a href="/books">All books</a></div>
    <ul class="grid">{books}</ul>
</section>

{newsletter(hub)}"""
    ld = {"@context": "https://schema.org", "@type": "Person", "name": hub["name"], "url": SITE + "/",
          "description": hub["tagline"], "image": SITE + "/resources/bryan-collins.jpeg",
          "sameAs": [hub["links"][k] for k in ("youtube", "github", "linkedin", "substack", "amazon")]}
    return page("/", "Bryan Collins", hub["tagline"], body, hub, ld)


def build_videos(hub, videos, snap):
    recent = videos[:24]
    top = sorted(videos, key=lambda v: v["views"], reverse=True)[:12]
    body = f"""<section class="hero">
    <h1>Videos</h1>
    <p class="lede">I film the builds: Claude Code, AI agents and the sites I run. Older videos cover writing tools and the craft of writing.</p>
    <div class="actions"><a class="btn btn-primary" href="/ai-ide-picker">Pick your AI coding IDE</a><a class="btn btn-ghost" href="{hub['links']['youtube']}">Subscribe on YouTube</a></div>
</section>
<section class="block">
    <div class="videos-picker-banner">
        <div>
            <h2>Cursor, VS Code, Claude Code, or Lovable?</h2>
            <p>Answer three quick questions to get the right editor setup and tailored starter rules (.cursorrules and CLAUDE.md).</p>
        </div>
        <a class="btn btn-primary" href="/ai-ide-picker">Launch the 30-second picker</a>
    </div>
</section>
<section class="block">
    <h2>Latest</h2>
    <ul class="videos">{''.join(video_card(v) for v in recent)}</ul>
</section>
<section class="block">
    <h2>Most watched</h2>
    <ul class="videos">{''.join(video_card(v) for v in top)}</ul>
</section>
{newsletter(hub, "Get new builds by email")}"""
    return page("/videos", "Videos · Bryan Collins",
                "Bryan Collins on YouTube: Claude Code builds, AI agent workflows, and writing tools.", body, hub)


def build_projects(hub):
    body = f"""<section class="hero">
    <h1>Projects</h1>
    <p class="lede">The sites and products I build and run. The code for the businesses stays private; the reusable parts are <a href="/skills/">open source</a>.</p>
</section>
<section class="block">{project_list(hub['projects'])}</section>
{newsletter(hub)}"""
    return page("/projects", "Projects · Bryan Collins",
                "Sites and data products built and run by Bryan Collins: Vendors.ie, Tenderwatch.ie, Leinster Insider and more.",
                body, hub)


STACK_CHIPS = [
    ("astro-static", "Astro / Static", True),
    ("nextjs-react", "Next.js / React", False),
    ("python-cli", "Python / CLI", False),
    ("netlify", "Netlify", True),
    ("cloudflare-workers", "Cloudflare Workers", False),
    ("github-actions", "GitHub Actions", True),
    ("markdown-vault", "Markdown Vault / Notes", False),
]


def build_skills_index(hub, skills, snap):
    groups, out = [], []
    for s in skills:
        if s["group"] not in groups:
            groups.append(s["group"])
    for g in groups:
        rows = "".join(
            f'<li class="card skill-card"><h3><a href="/skills/{esc(s["name"])}">/{esc(s["name"])}</a></h3><p>{esc(first_sentence(s["blurb"]))}</p><a class="more internal" href="/skills/{esc(s["name"])}">Read and install</a></li>'
            for s in skills if s["group"] == g)
        out.append(f'<p class="group-title">{esc(g)}</p><ul class="grid">{rows}</ul>')

    chips_html = "".join(
        f'<button type="button" class="stack-chip" data-stack="{esc(key)}" aria-pressed="{"true" if default_on else "false"}">{esc(label)}</button>'
        for key, label, default_on in STACK_CHIPS
    )
    picker_items = "".join(
        f'<label class="skill-pick-item">'
        f'<input type="checkbox" class="skill-checkbox" data-skill="{esc(s["name"])}" checked>'
        f'<span class="skill-pick-meta">'
        f'<span class="skill-pick-top"><span class="skill-pick-name">/{esc(s["name"])}</span><span class="rec-pill" hidden>Recommended</span></span>'
        f'<span class="skill-pick-desc">{esc(first_sentence(s["blurb"]))}</span>'
        f'</span></label>'
        for s in skills
    )
    bundle_data = json.dumps(
        [{"name": s["name"], "group": s["group"], "summary": first_sentence(s["blurb"])} for s in skills],
        ensure_ascii=False,
    )

    body = f"""<section class="hero">
    <h1>Claude Code Skills &amp; Stack Builder</h1>
    <p class="lede">Configure a tailored CLAUDE.md, AGENTS.md, and slash-command installer from the {len(skills)} open-source agent workflows I run every day.</p>
    <p>Each skill is a plain Markdown procedure. They ship as Claude Code slash commands inside <code>.claude/commands/</code>, and the same text works in Cursor, Windsurf, or any coding agent. MIT licensed.</p>
    <div class="actions"><a class="btn btn-primary" href="#skills-bundle-builder">Build your stack bundle</a><a class="btn btn-ghost" href="https://github.com/{SKILLS_REPO}">github.com/{SKILLS_REPO}</a></div>
</section>
<section id="skills-bundle-builder" class="bundle-builder-section">
    <div class="bundle-builder">
        <div class="block-head" style="margin-bottom:8px;">
            <div>
                <h2>Interactive Claude Code &amp; Agent Stack Bundle Builder</h2>
                <p class="sub" style="margin:4px 0 0;">Pick your stack, choose your slash commands, and export a ready-to-run <code>AGENTS.md</code> plus <code>.claude/commands/</code> installer.</p>
            </div>
        </div>

        <div class="bundle-step">
            <div class="bundle-step-head">
                <h3><span class="bundle-step-label">Step 1</span>Pick your stack</h3>
                <span class="muted small">Auto-selects the slash commands and guardrails that fit your repo</span>
            </div>
            <div class="stack-chips" role="group" aria-label="Technology stack">{chips_html}</div>
        </div>

        <div class="bundle-step">
            <div class="bundle-step-head">
                <h3><span class="bundle-step-label">Step 2</span>Pick slash commands (<span id="bundle-selected-count">{len(skills)} of {len(skills)} selected</span>)</h3>
                <div class="picker-controls">
                    <button type="button" class="picker-link-btn" id="skills-select-recommended">Select recommended</button>
                    <button type="button" class="picker-link-btn" id="skills-select-all">Select all {len(skills)}</button>
                    <button type="button" class="picker-link-btn" id="skills-clear-all">Clear</button>
                </div>
            </div>
            <div class="skill-picker-grid">{picker_items}</div>
        </div>

        <div class="bundle-step">
            <div class="bundle-step-head">
                <h3><span class="bundle-step-label">Step 3</span>Live preview &amp; install</h3>
                <div class="bundle-tabs" role="tablist" aria-label="Bundle preview format">
                    <button type="button" role="tab" class="bundle-tab" data-tab="agents" aria-selected="true">AGENTS.md / CLAUDE.md</button>
                    <button type="button" role="tab" class="bundle-tab" data-tab="installer">install-claude-skills.sh</button>
                </div>
            </div>
            <pre class="bundle-preview"><code id="bundle-preview-code">Loading bundle preview...</code></pre>
            <div class="bundle-actions">
                <button type="button" class="btn-action primary" id="copy-agents-md">Copy combined AGENTS.md</button>
                <button type="button" class="btn-action" id="download-sh-bundle">Download .sh installer</button>
                <button type="button" class="btn-action" id="download-md-bundle">Download .md bundle</button>
                <span id="bundle-action-feedback" class="muted small" role="status" aria-live="polite"></span>
            </div>

            <div class="bundle-email-box">
                <div>
                    <h3>Email me this bundle + weekly operator field notes</h3>
                    <p>Get the Claude Code Starter Pack in your inbox now, plus weekly notes on what worked and what broke across live builds.</p>
                </div>
                <div>
                    <form class="bc-subscribe signup bundle-signup" data-form="skills-bundle-builder" data-source="skills-bundle-builder" action="/.netlify/functions/subscribe" method="post">
                        <input type="hidden" name="lane" value="claude">
                        <input type="hidden" name="form" value="skills-bundle-builder">
                        <input type="hidden" name="source" value="skills-bundle-builder">
                        <input type="hidden" name="elapsed" value="">
                        {HONEYPOT}
                        <div class="signup-fields">
                            <label class="sr" for="bundle-nl-email">Email address</label>
                            <input id="bundle-nl-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" required>
                            <button type="submit"><span>Email me the starter pack</span></button>
                        </div>
                        <div id="bundle-signup-status" class="bundle-status" role="status" aria-live="polite"></div>
                    </form>
                </div>
            </div>
        </div>
    </div>
    <script type="application/json" id="skills-bundle-data">{bundle_data}</script>
</section>
<section class="block install">
    <h2>Install all {len(skills)} skills via Git</h2>
<pre><code>git clone https://github.com/{SKILLS_REPO}.git
cp agent-skills/skills/*.md ~/.claude/commands/</code></pre>
</section>
<section class="block">
    <div class="block-head"><h2>Browse all {len(skills)} Claude Code skills</h2><a href="/mba-frameworks">Strategy calculators</a></div>
    {''.join(out)}
</section>
{newsletter(hub, "Get new skills by email")}"""

    web_app_ld = {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "name": "Claude Code Stack & Skill Bundle Builder",
        "url": f"{SITE}/skills/",
        "description": "Interactive builder that generates tailored CLAUDE.md and AGENTS.md stack rules plus a shell installer for 13 open-source Claude Code slash commands.",
        "applicationCategory": "DeveloperApplication",
        "operatingSystem": "macOS, Linux, Windows",
        "isAccessibleForFree": True,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        "author": {"@type": "Person", "name": "Bryan Collins", "url": f"{SITE}/"},
    }
    item_list_ld = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "Open-Source Claude Code Skills by Bryan Collins",
        "numberOfItems": len(skills),
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": idx + 1,
                "name": f"/{s['name']}",
                "description": first_sentence(s["blurb"]),
                "url": f"{SITE}/skills/{s['name']}",
            }
            for idx, s in enumerate(skills)
        ],
    }
    code_ld = {
        "@context": "https://schema.org",
        "@type": "SoftwareSourceCode",
        "name": "Agent skills",
        "codeRepository": f"https://github.com/{SKILLS_REPO}",
        "license": "https://opensource.org/licenses/MIT",
        "author": {"@type": "Person", "name": "Bryan Collins", "url": f"{SITE}/"},
    }
    return page(
        "/skills/",
        "Claude Code Skills & Agent Stack Bundle Builder | Bryan Collins",
        "Build a custom CLAUDE.md, AGENTS.md, and slash-command installer from 13 open-source, MIT-licensed Claude Code skills by Bryan Collins.",
        body,
        hub,
        [web_app_ld, item_list_ld, code_ld],
        extra_scripts=["/resources/skills-bundle-builder.js"],
    )


def build_skill(hub, s, skills):
    raw = f"https://raw.githubusercontent.com/{SKILLS_REPO}/main/skills/{s['name']}.md"
    src = f"https://github.com/{SKILLS_REPO}/blob/main/skills/{s['name']}.md"
    desc = first_sentence(s["blurb"])
    others = "".join(f'<li><a href="/skills/{esc(o["name"])}"><code>/{esc(o["name"])}</code></a></li>'
                     for o in skills if o["name"] != s["name"])
    body = f"""<nav class="crumbs"><a href="/skills/">Agent skills &amp; bundle builder</a> /</nav>
<section class="hero">
    <h1><code>/{esc(s['name'])}</code></h1>
    <p class="muted">{esc(s['group'])}</p>
    {md(s['blurb'])}
</section>
<section class="block install">
    <h2>Install</h2>
<pre><code>curl -o ~/.claude/commands/{esc(s['name'])}.md \\
  {raw}</code></pre>
    <p class="small">Then run <code>/{esc(s['name'])}</code> in Claude Code, or combine it with other workflows in the <a href="/skills/#skills-bundle-builder">Stack Bundle Builder</a>. <a href="{src}">View on GitHub</a>.</p>
</section>
<section class="block">
    <h2>The procedure</h2>
    <article class="prose">{md(s['body'], shift=1)}</article>
</section>
<section class="block"><h2>More skills</h2><ul class="inline">{others}</ul></section>
{newsletter(hub, "Get new skills by email")}"""
    code_ld = {
        "@context": "https://schema.org",
        "@type": "SoftwareSourceCode",
        "name": f"/{s['name']}",
        "description": desc,
        "codeRepository": f"https://github.com/{SKILLS_REPO}",
        "license": "https://opensource.org/licenses/MIT",
        "programmingLanguage": "Markdown",
        "author": {"@type": "Person", "name": "Bryan Collins", "url": f"{SITE}/"},
    }
    howto_ld = {
        "@context": "https://schema.org",
        "@type": "HowTo",
        "name": f"How to install and run /{s['name']} in Claude Code",
        "description": desc,
        "step": [
            {
                "@type": "HowToStep",
                "position": 1,
                "name": "Download the skill Markdown file",
                "text": f"Download {raw} into ~/.claude/commands/{s['name']}.md or your project .claude/commands/ folder.",
            },
            {
                "@type": "HowToStep",
                "position": 2,
                "name": f"Invoke /{s['name']} in Claude Code",
                "text": f"Type /{s['name']} inside Claude Code (or paste the Markdown procedure into Cursor or your coding agent).",
            },
        ],
    }
    return page(
        f"/skills/{s['name']}",
        f"/{s['name']}: Claude Code Skill & Workflow | Bryan Collins",
        desc,
        body,
        hub,
        [code_ld, howto_ld],
    )


def build_books(hub):
    rows = "".join(
        f'<li class="card"><h3>{esc(b["title"])}</h3><p>{esc(b["desc"])}</p><a class="more" href="{esc(b["payhip"])}">Buy direct</a></li>'
        for b in hub["books"])
    body = f"""<section class="hero">
    <h1>Books</h1>
    <p class="lede">Books on writing, creativity and building a creative business. Buy direct to support my work, or find them on Amazon with Kindle Unlimited.</p>
    <div class="actions"><a class="btn btn-ghost" href="{hub['links']['amazon']}">Amazon author page</a></div>
</section>
<section class="block"><ul class="grid">{rows}</ul></section>
{newsletter(hub)}"""
    return page("/books", "Books · Bryan Collins",
                "Books by USA Today bestselling author Bryan Collins on writing, creativity and creative business.", body, hub)


def is_external_url(url):
    return url.startswith("https://") and not url.startswith(SITE + "/")


def render_proof_link(link, track_id, card_id):
    url = link["url"]
    ext = is_external_url(url)
    attrs = ' target="_blank" rel="noopener"' if ext else ""
    cls = "proof-link" if ext else "proof-link internal"
    return (
        f'<a class="{cls}" href="{esc(url)}"{attrs} '
        f'data-proof-link data-proof-track="{esc(track_id)}" '
        f'data-proof-card="{esc(card_id)}">{esc(link["label"])}</a>'
    )


def build_work_hub(hub, proof, skills):
    hero = proof["hero"]
    w = hub["work"]
    actions = "".join(
        f'<a class="btn {"btn-primary" if a.get("primary") else "btn-ghost"}" '
        f'href="{esc(a["url"])}"'
        f'{" target=\"_blank\" rel=\"noopener\"" if is_external_url(a["url"]) else ""}>'
        f'{esc(a["label"])}</a>'
        for a in hero["actions"]
    )
    tabs = [
        '<button type="button" role="tab" class="work-tab" id="tab-all" '
        'data-track="all" aria-selected="true">All tracks</button>'
    ]
    for tr in proof["tracks"]:
        tid = esc(tr["id"])
        tabs.append(
            f'<button type="button" role="tab" class="work-tab" id="tab-{tid}" '
            f'data-track="{tid}" aria-selected="false">{esc(tr["tab_label"])}</button>'
        )

    track_sections = []
    ld_items = []
    pos = 1
    for tr in proof["tracks"]:
        tid = tr["id"]
        cards_html = []
        for c in tr["cards"]:
            ext_primary = is_external_url(c["url"])
            primary_attrs = ' target="_blank" rel="noopener"' if ext_primary else ""
            links_html = "".join(render_proof_link(lk, tid, c["id"]) for lk in c["links"])
            cards_html.append(
                f'<li class="card proof-card">'
                f'<span class="tag">{esc(c["badge"])}</span>'
                f'<h3><a href="{esc(c["url"])}"{primary_attrs} '
                f'data-proof-link data-proof-track="{esc(tid)}" '
                f'data-proof-card="{esc(c["id"])}">{esc(c["title"])}</a></h3>'
                f'<p class="proof-metric">{esc(c["metric"])}</p>'
                f'<p class="proof-summary">{esc(c["summary"])}</p>'
                f'<div class="proof-links">{links_html}</div>'
                f'</li>'
            )
            ld_items.append({
                "@type": "ListItem",
                "position": pos,
                "name": c["title"],
                "description": c["metric"],
                "url": c["url"],
            })
            pos += 1
        track_sections.append(
            f'<section class="block work-track" id="track-{esc(tid)}" '
            f'data-track-panel="{esc(tid)}" aria-labelledby="heading-{esc(tid)}">'
            f'<div class="work-track-head">'
            f'<h2 id="heading-{esc(tid)}">{esc(tr["title"])}</h2>'
            f'<p class="work-targets">Target teams: {esc(tr["target_orgs"])}</p>'
            f'<p class="sub">{esc(tr["summary"])}</p>'
            f'</div>'
            f'<ul class="grid work-grid">{"".join(cards_html)}</ul>'
            f'</section>'
        )

    roles = "".join(
        f'<li class="card"><p class="meta">{esc(r["dates"])}</p><h3>{esc(r["title"])}</h3><p class="muted">{esc(r["org"])}</p>'
        f'<ul>{"".join(f"<li>{esc(p)}</li>" for p in r["points"])}</ul></li>' for r in w["roles"]
    )
    sk = "".join(
        f'<div class="card"><h3>{esc(g["name"])}</h3><ul>{"".join(f"<li>{esc(i)}</li>" for i in g["items"])}</ul></div>'
        for g in w["skills"]
    )

    body = f"""<section class="hero">
    <h1>{esc(hero['headline'])}</h1>
    <p class="lede">{esc(hero['lede'])}</p>
    <p>{esc(hero['open_to'])}</p>
    <div class="actions">{actions}</div>
</section>
<section class="work-filter-band" aria-label="Filter proof by hiring track">
    <div class="work-filter-inner">
        <div class="work-tabs" role="tablist" aria-label="Role tracks">{''.join(tabs)}</div>
        <p id="work-filter-status" class="work-status muted small" role="status" aria-live="polite">Showing all three role tracks. Select a track to focus the view.</p>
    </div>
</section>
{''.join(track_sections)}
<section class="block">
    <h2>Experience</h2>
    <ul class="roles grid">{roles}</ul>
</section>
<section class="block">
    <h2>Core capabilities</h2>
    <div class="grid cols">{sk}</div>
</section>
{newsletter(hub, "Follow the live builds")}"""

    profile_ld = {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        "name": "Work & Proof of Shipped Systems | Bryan Collins",
        "url": f"{SITE}/work/",
        "mainEntity": {
            "@type": "Person",
            "name": hub["name"],
            "url": f"{SITE}/",
            "sameAs": [hub["links"][k] for k in ("youtube", "github", "linkedin", "substack")],
        },
    }
    item_list_ld = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "Shipped Products, Developer Systems & AI Workflows by Bryan Collins",
        "numberOfItems": len(ld_items),
        "itemListElement": ld_items,
    }
    return page(
        "/work/",
        "Work & Proof of Shipped Systems | Bryan Collins",
        "Role-matched proof of shipped software products, interactive growth tools, regulated data pipelines, and open-source AI agent systems by Bryan Collins.",
        body,
        hub,
        [profile_ld, item_list_ld],
        extra_scripts=["/resources/work-hub.js"],
    )


# ---------------------------------------------------------------- main

def write(rel, text):
    for pat in LEAK_PATTERNS:
        m = re.search(pat, text)
        if m:
            sys.exit(f"refusing to write {rel}: matches private pattern {pat!r} near {text[max(0, m.start()-60):m.end()+60]!r}")
    if "\u2014" in text or "\u2013" in text:
        print(f"warning: em/en dash in {rel}")
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text)
    return rel


def update_sitemap(paths):
    """Add any generated page missing from sitemap.xml; bump lastmod on all of them."""
    f = ROOT / "sitemap.xml"
    xml = f.read_text()
    xml = re.sub(
        r'\s*<url>\s*<loc>https://bryancollins\.com/work-with-me</loc>.*?</url>',
        "",
        xml,
        flags=re.S,
    )
    today = dt.date.today().isoformat()
    for path in paths:
        loc = f"<loc>{SITE}{path}</loc>"
        m = re.search(re.escape(loc) + r"\s*<lastmod>[^<]*</lastmod>", xml)
        if m:
            xml = xml.replace(m.group(0), f"{loc}\n    <lastmod>{today}</lastmod>")
        else:
            xml = xml.replace("</urlset>", f"  <url>\n    {loc}\n    <lastmod>{today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>\n</urlset>")
    f.write_text(xml)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--videos-from", help="youtube-cli dump-*.json to snapshot into data/videos.json")
    ap.add_argument("--skills-from", help="local clone of agent-skills to snapshot into data/skills.json")
    a = ap.parse_args()
    if a.videos_from:
        refresh_videos(a.videos_from)
    if a.skills_from:
        refresh_skills(a.skills_from)

    hub = json.load(open(DATA / "hub.json"))
    proof = json.load(open(DATA / "work-proof.json"))
    vsnap = json.load(open(DATA / "videos.json"))
    ssnap = json.load(open(DATA / "skills.json"))
    videos, skills = vsnap["videos"], ssnap["skills"]

    written = [
        write("index.html", build_index(hub, videos, skills)),
        write("videos.html", build_videos(hub, videos, vsnap)),
        write("projects.html", build_projects(hub)),
        write("books.html", build_books(hub)),
        write("work/index.html", build_work_hub(hub, proof, skills)),
        write("skills/index.html", build_skills_index(hub, skills, ssnap)),
    ]
    stale = {p.name for p in (ROOT / "skills").glob("*.html")} - {"index.html"} - {f"{s['name']}.html" for s in skills}
    for s in skills:
        written.append(write(f"skills/{s['name']}.html", build_skill(hub, s, skills)))
    for name in sorted(stale):
        (ROOT / "skills" / name).unlink()
        print(f"removed skills/{name} (no longer in agent-skills)")
    update_sitemap(["/", "/videos", "/projects", "/books", "/work/", "/skills/", "/ai-ide-picker"] + [f"/skills/{s['name']}" for s in skills])
    print(f"wrote {len(written)} pages")


if __name__ == "__main__":
    main()
