# Agent Guidelines — Daniyusk Portfolio

Read [DESIGN.md](./DESIGN.md) and [PRODUCT.md](./PRODUCT.md) before making UI or copy changes. When those docs and these rules intersect, **simplicity always wins**.

## Radical UX Simplicity (Non-Negotiable)

Visitors should glance at any section and immediately understand it without effort or visual clutter.

- **One job per section.** Keep every section focused on a single purpose. Do not turn a section into a mini-page with multiple layers, cross-links, or extra CTAs.
- **Never invent unrequested UI elements.** Do not add contextual footers (e.g., `Applied in`, `Need a build?`, `Grounded in`), per-column micro-CTAs, eyebrows/kickers above headings, decorative status pills, or extra dividers unless explicitly requested.
- **If the heading and items speak for themselves, stop.** Do not write explanatory paragraphs or descriptions under self-explanatory group titles.
- **Subtract before adding.** When improving a cluttered section, simplify structure and remove noise rather than layering new widgets, labels, or controls on top.
- **Real affordances only.** Never apply button-like hover effects (lift, glow, border highlight, scale) to non-interactive elements.
- **Scope proof to where it belongs.** `PRODUCT.md` emphasizes verifiable project and academic proof for `Projects` and `About`. Do not inject proof links, citations, or secondary CTAs into unrelated sections like `Technologies & Skills`.

## Visual & Content Standards

- Follow [DESIGN.md](./DESIGN.md): deep obsidian canvas (`#0a0a0f`), restrained violet accents (`#7c3aed` / `#c4b5fd`), high contrast (WCAG AA), `Figtree` for headings/body/names, and `JetBrains Mono` strictly for short metadata/tags/counts.
- Avoid nested bordered cards (cards/pills with borders inside bordered cards).
- Keep all public UI copy concise and in English.
- Never fabricate metrics, testimonials, benchmarks, or dates.

## Engineering Workflow

- Package manager: `pnpm`
- Verification before finishing code changes: `pnpm run check` (runs Biome lint/format, Vitest, and `tsc -b && vite build`).
