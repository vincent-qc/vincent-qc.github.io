# Vincent’s portfolio

| Project | Run locally | Production build |
| --- | --- | --- |
| [GitHub Pages site](old/) | `cd old && pnpm install --frozen-lockfile && pnpm dev` | `pnpm build` in `old/` |
| [Portfolio with interactive islands](porfolio/) | `cd porfolio && bun install --frozen-lockfile && bun run dev` | `bun run build` in `porfolio/` |
| [Little RL Worlds](environments/) | `python -m pip install -e ./environments` | `python -m build environments` with [build](https://build.pypa.io/) installed |

[GitHub Pages](.github/workflows/main.yml) uses Node 22 and pnpm 10. It publishes `old/dist/` to [www.vincentqi.dev](https://www.vincentqi.dev/).

The island site uses its own dependencies and shares the hall and glass color with `old/src/scenes/`. It loads the three simulations and the dragon from `environments/`. Keep the sibling directories together. Vite generates the Campus routes, island cache worker and static pages for `/work`, `/writings` and each [Markdown article](porfolio/writings/).

See the [Python guide](environments/GYM.md) for the Gymnasium APIs, training and optional video recording.
