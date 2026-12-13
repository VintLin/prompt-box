<p align="right">
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="PromptBox 细线拟物提示词收集箱，展示层叠索引卡片与实体盒子">
</p>

<p align="center">
  <a href="https://vintlin.com/prompt-box/"><img src="https://img.shields.io/badge/在线体验-vintlin.com%2Fprompt--box-cb4e2d?style=flat-square" alt="在线体验"></a>
  <img src="https://img.shields.io/badge/status-MVP-cb4e2d?style=flat-square" alt="MVP 状态">
  <img src="https://img.shields.io/badge/react-19-22221f?style=flat-square" alt="React 19">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22221f?style=flat-square" alt="MIT 开源协议"></a>
</p>

PromptBox 是一个静态的细线拟物提示词收集箱，用来保存经得起实际工作的提示词。打开卡片即可预览意图、阅读原文、查看来源并复制使用。

**在线体验：** https://vintlin.com/prompt-box/

## 界面预览

应用默认把实体卡片盒居中展示。悬停卡片会让它轻轻抽出，点击后收集箱向左移动并在右侧展开展示全文、来源和作者链接。首次本地预览后会把真实界面截图补入 `assets/readme/`。

## 核心功能

- **索引卡片**，包含标题、提示词全文、原帖链接、作者主页、标签和中文说明。
- **实体卡片盒交互**，支持悬停抽出、全文展开、按 Esc 关闭和移动端纵向降级。
- **轻量筛选**，支持关键词、分类和标签筛选。
- **一键复制**，提供明确的复制成功反馈，并用本地首字母头像保证离线可读。
- **静态数据工作流**，通过带类型的 `src/data/prompts.ts` 持续追加内容，无需后端。

## 快速开始

```bash
npm install
npm run dev
```

分享改动前运行完整校验。

```bash
npm run check
npm run test
npm run build
```

## 架构与文档

- `src/data/prompts.ts` 是策展卡片和 `PromptCard` Schema 的唯一数据入口。
- `src/lib/promptState.ts` 放置界面和测试共用的纯 reducer 与筛选逻辑。
- `src/App.tsx` 负责收集箱交互流程以及来源链接。
- `src/styles.css` 定义纸张、金属、细线边框和分层投影组成的 Hardline 视觉系统。

首批内容来自本地 Blog 文章中整理的 Lauren Tan / `@poteto` 推文。提示词正文保留文章提供的英文原文，并附上中文说明。

## 开源协议

[MIT](./LICENSE)
