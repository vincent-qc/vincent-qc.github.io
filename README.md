# Vincent’s portfolio

| Project | Run locally | Production build |
| --- | --- | --- |
| [Portfolio with interactive islands](porfolio/) | `cd porfolio && bun install --frozen-lockfile && bun run dev` | `bun run build` in `porfolio/` |
| [Previous portfolio](old/) | `cd old && pnpm install --frozen-lockfile && pnpm dev` | `pnpm build` in `old/` |
| [Little RL Worlds](environments/) | `python -m pip install -e ./environments` | `python -m build environments` with [build](https://build.pypa.io/) installed |

[GitHub Pages](.github/workflows/main.yml) uses Node 22 and Bun 1.3.9. It publishes `porfolio/dist/` to [www.vincentqi.dev](https://www.vincentqi.dev/) on pushes to `main`.

The island site uses its own dependencies and shares the hall and glass color with `old/src/scenes/`. It loads the three simulations and the dragon from `environments/`. Keep the sibling directories together. Vite generates the Campus routes, island cache worker and static pages for `/work`, `/writings` and each [Markdown article](porfolio/writings/).

To set a writing's link preview, put an image next to `main.md` and add `"thumbnail": "cover.png"` to its `metadata.json`. A path starting with `/` points into `porfolio/public/`, as in the [Gymfight article](porfolio/writings/building-teamfight-tactics-sim/metadata.json).

If the thumbnail is omitted or unreadable, the build renders the title, author, reading time and date in Lora on white. The author defaults to Vincent Qi and can be set with `author` in `metadata.json`. Check the generated image at `porfolio/dist/writings/<url>/preview.png`.

See the [Python guide](environments/GYM.md) for the Gymnasium APIs, training and optional video recording.
