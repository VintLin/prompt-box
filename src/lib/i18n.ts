import type { PromptCard, PromptCategory } from '../data/prompts'

export type Locale = 'en' | 'zh-CN'

export const LOCALE_OPTIONS: readonly { value: Locale; label: string; shortLabel: string }[] = [
  { value: 'zh-CN', label: '中文', shortLabel: '中文' },
  { value: 'en', label: 'English', shortLabel: 'EN' },
]

export function getLocaleLabel(locale: Locale): string {
  return LOCALE_OPTIONS.find((item) => item.value === locale)?.label ?? locale
}

export function getInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en'
  try {
    const saved = window.localStorage.getItem('promptbox:locale')
    if (saved === 'zh-CN' || saved === 'en') return saved
  } catch {}
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
    return 'zh-CN'
  }
  return 'en'
}

export const CATEGORY_LABELS: Record<Locale, Record<PromptCategory, string>> = {
  en: {
    Repository: 'Repository',
    Evidence: 'Evidence',
    Vocabulary: 'Vocabulary',
    Automation: 'Automation',
    'Personal agent': 'Personal agent',
  },
  'zh-CN': {
    Repository: '仓库工程',
    Evidence: '实证检验',
    Vocabulary: '词汇对齐',
    Automation: '自动化',
    'Personal agent': '个人 Agent',
  },
}

export type UIMessages = {
  languageLabel: string
  openDirectory: string
  closeDirectory: string
  switchToDark: string
  switchToLight: string
  githubRepo: string
  promptDirectory: string
  indexPrefix: string
  searchPlaceholder: string
  searchAriaLabel: string
  clearSearch: string
  emptySearch: (query: string) => string
  emptyBox: string
  prevCards: string
  nextCards: string
  scrollBoxesLeft: string
  scrollBoxesRight: string
  archiveBoxShelf: string
  promptCollectionBox: string
  viewSource: string
  copyPrompt: string
  copied: string
  closeDetails: string
  closeEscTitle: string
  charsCount: (count: number) => string
  originalButton: string
  originalButtonTitle: string
  translatedButtonTitle: (langLabel: string) => string
  promptContentLanguageGroup: string
  openCardAria: (title: string) => string
  fullPromptAria: (title: string) => string
  boxSvgAria: (boxTitle: string) => string
  scrubSliderAria: (boxTitle: string) => string
}

export const UI_MESSAGES: Record<Locale, UIMessages> = {
  en: {
    languageLabel: 'Language',
    openDirectory: 'Open prompt directory',
    closeDirectory: 'Close prompt directory',
    switchToDark: 'Switch to dark theme',
    switchToLight: 'Switch to light theme',
    githubRepo: 'GitHub repository',
    promptDirectory: 'Prompt directory',
    indexPrefix: 'INDEX',
    searchPlaceholder: 'Search title, author, summary...',
    searchAriaLabel: 'Search prompts',
    clearSearch: 'Clear search',
    emptySearch: (query) => `No prompts match “${query}”.`,
    emptyBox: 'No cards in this archive box.',
    prevCards: 'Previous cards in tray',
    nextCards: 'Next cards in tray',
    scrollBoxesLeft: 'Scroll archive boxes left',
    scrollBoxesRight: 'Scroll archive boxes right',
    archiveBoxShelf: 'Archive box shelf',
    promptCollectionBox: 'Prompt collection box',
    viewSource: 'View source',
    copyPrompt: 'Copy prompt',
    copied: 'Copied',
    closeDetails: 'Close prompt details',
    closeEscTitle: 'Close (Esc)',
    charsCount: (count) => `${count} chars`,
    originalButton: 'Original',
    originalButtonTitle: 'Show original prompt',
    translatedButtonTitle: (langLabel) => `Show ${langLabel} translation`,
    promptContentLanguageGroup: 'Prompt language view',
    openCardAria: (title) => `Open ${title}`,
    fullPromptAria: (title) => `${title} full prompt`,
    boxSvgAria: (boxTitle) => `3D isometric prompt archive box — ${boxTitle}`,
    scrubSliderAria: (boxTitle) => `Scrub cards in ${boxTitle}`,
  },
  'zh-CN': {
    languageLabel: '语言',
    openDirectory: '打开提示词目录',
    closeDirectory: '关闭提示词目录',
    switchToDark: '切换到深色主题',
    switchToLight: '切换到浅色主题',
    githubRepo: 'GitHub 仓库',
    promptDirectory: '提示词目录',
    indexPrefix: '目录',
    searchPlaceholder: '搜索标题、作者、简介...',
    searchAriaLabel: '搜索提示词',
    clearSearch: '清空搜索',
    emptySearch: (query) => `没有匹配“${query}”的提示词。`,
    emptyBox: '该收集箱暂无卡片。',
    prevCards: '上一组卡片',
    nextCards: '下一组卡片',
    scrollBoxesLeft: '向左滑动收集箱',
    scrollBoxesRight: '向右滑动收集箱',
    archiveBoxShelf: '收集箱列表',
    promptCollectionBox: '提示词收集箱',
    viewSource: '查看原文出处',
    copyPrompt: '复制提示词',
    copied: '已复制',
    closeDetails: '关闭提示词详情',
    closeEscTitle: '关闭 (Esc)',
    charsCount: (count) => `${count} 字符`,
    originalButton: '原文',
    originalButtonTitle: '查看提示词原文',
    translatedButtonTitle: (langLabel) => `查看${langLabel}译文`,
    promptContentLanguageGroup: '提示词语言切换',
    openCardAria: (title) => `打开 ${title}`,
    fullPromptAria: (title) => `${title} 完整提示词`,
    boxSvgAria: (boxTitle) => `3D 等轴测提示词收集箱 — ${boxTitle}`,
    scrubSliderAria: (boxTitle) => `拖动浏览 ${boxTitle} 的卡片`,
  },
}

export type LocalizedPromptView = {
  title: string
  categoryLabel: string
  summary: string
  tags: string[]
  prompt: string
  originalPrompt: string
  hasTranslationForLocale: boolean
}

export function getLocalizedPrompt(prompt: PromptCard, locale: Locale): LocalizedPromptView {
  const tr = prompt.translations?.[locale]
  const categoryLabel = CATEGORY_LABELS[locale][prompt.category]
  const isOriginal = locale === prompt.originalLanguage

  return {
    title: tr?.title ?? prompt.title,
    categoryLabel,
    summary: tr?.summary ?? prompt.summary,
    tags: tr?.tags ?? prompt.tags,
    prompt: isOriginal ? prompt.prompt : (tr?.prompt ?? prompt.translatedPrompt ?? prompt.prompt),
    originalPrompt: prompt.prompt,
    hasTranslationForLocale: !isOriginal && Boolean(tr?.prompt ?? prompt.translatedPrompt),
  }
}
