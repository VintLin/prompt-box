<p align="right">
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="PromptBox tactile prompt archive with layered index cards and an archive box">
</p>

<p align="center">
  <a href="https://vintlin.com/prompt-box/"><img src="https://img.shields.io/badge/live_demo-vintlin.com%2Fprompt--box-cb4e2d?style=flat-square" alt="Live Demo"></a>
  <img src="https://img.shields.io/badge/status-MVP-cb4e2d?style=flat-square" alt="MVP status">
  <img src="https://img.shields.io/badge/react-19-22221f?style=flat-square" alt="React 19">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22221f?style=flat-square" alt="MIT License"></a>
</p>

PromptBox is a static, tactile archive for prompts that survive contact with real work. Open a card, preview the intent, read the full source, and copy the prompt without leaving the box.

**Live Demo:** https://vintlin.com/prompt-box/

## Showcase

The app is designed as a centered physical card file. Hover a card to pull it out slightly, then open it to shift the box left and reveal the full prompt with source and author links. A real UI capture will be added to `assets/readme/` after the first local preview pass.

## Features

- **Indexed prompt cards** with title, full prompt, source URL, author profile, tags, and a short editorial note.
- **Physical card-box interaction** with hover lift, full-card expansion, keyboard Escape close, and responsive mobile stacking.
- **Lightweight curation tools** with keyword search, category filtering, and tag filtering.
- **One-click copying** with visible success feedback and a local-initial avatar fallback.
- **Static data workflow** through a typed `src/data/prompts.ts` collection that can grow without a backend.

## Quick Start

```bash
npm install
npm run dev
```

Run the verification suite before sharing a change.

```bash
npm run check
npm run test
npm run build
```

## Architecture & Docs

- `src/data/prompts.ts` is the source of truth for curated cards and the `PromptCard` schema.
- `src/lib/promptState.ts` contains the pure reducer and filtering logic used by the interface and tests.
- `src/App.tsx` owns the card-box interaction flow and source links.
- `src/styles.css` defines the hardline tactile visual system with paper, metal, hairline borders, and layered shadows.

The first collection is seeded from Lauren Tan / `@poteto` posts referenced by the local Blog article. Prompt bodies are kept in the original English wording supplied by that article, with Chinese notes for context.

## License

[MIT](./LICENSE)
