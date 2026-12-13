export type PromptCategory =
  | 'Repository'
  | 'Evidence'
  | 'Vocabulary'
  | 'Automation'
  | 'Personal agent'

export type PromptCard = {
  id: string
  title: string
  category: PromptCategory
  tags: string[]
  sourceUrl: string
  author: {
    name: string
    handle: string
    profileUrl: string
    initials: string
    avatarUrl?: string
  }
  prompt: string
  summary: string
  translatedPrompt?: string
  date: string
}

const poteto = {
  name: 'Lauren Tan',
  handle: '@poteto',
  profileUrl: 'https://x.com/poteto',
  initials: 'LT',
} as const

const source = (status: string) => `https://x.com/poteto/status/${status}`

export const prompts = [
  {
    id: 'audit-agent-text',
    title: 'Audit agent-facing text',
    category: 'Repository',
    tags: ['audit', 'documentation', 'evals', 'tests'],
    sourceUrl: source('2128595523787431957'),
    author: poteto,
    date: '2026-12-04',
    summary: '把不可执行的仓库说明压缩成代码、类型、lint 和测试，再用盲测验证剩余文字是否值得占用上下文。',
    translatedPrompt: '审计仓库里所有面向 agent 的非结构化文本，把能机械化的规则迁移到代码和测试里，并用隔离实验验证剩余说明的真实价值。',
    prompt: `here's a prompt you can try

Audit all unstructured agent-facing text in this repo (AGENTS.md, skills, cursor rules, architecture/spec markdown docs) and replace as much of it as possible with executable code, types, lints, and tests. Then prove empirically what text actually earns its context window.

1. Inventory: list every doc, rule, and skill file, its byte size, and classify each claim into:
   - Restates code or types (delete)
   - Mechanically enforceable (convert into a linter, compiler check, typed API, or test, then delete the prose)
   - Irreducible judgment call (candidate to keep, only if concise)

2. Prune and enforce: move enforceable rules into CI/lints/tests first, delete the dead prose, and shrink root instructions to only what automated checks cannot catch.

3. Run a blinded ablation eval before keeping any remaining instructions/skills:
   - Pick 1 to 2 representative real tasks from this repo with an objective rubric and stress tests.
   - Pre-register a prune rule before running (for example: drop the larger text set unless its median beats the smaller set by at least 2 points).
   - Run 3 fresh isolated replicates per condition on clean commits that differ ONLY in the text under test:
     - A: full current instructions/skills
     - B: domain-only instructions
     - C: minimal root instructions only (0 skills/extra docs)
   - Audit transcripts for leaks (verify which files were actually opened vs just sitting in the system prompt).
   - Grade blinded diffs + built artifacts only (strip branch names, SHAs, and notes) using a separate judge model + automated probe tests.

4. Report the scorecard, which docs/skills were never opened, where extra text hurt or helped, and delete everything that fails the pre-registered prune rule. Turn any recurring failure modes into tests or lints, not new prose.`
  },
  {
    id: 'rearchitect-agent-friendly',
    title: 'Rearchitect for agents',
    category: 'Repository',
    tags: ['architecture', 'history', 'prototype', 'planning'],
    sourceUrl: source('2111133080526495985'),
    author: poteto,
    date: '2026-10-17',
    summary: '从历史反馈和提交记录中找出 agent 高频踩坑，先做原型和数据验证，再提出适合审阅的架构改造计划。',
    translatedPrompt: '让 agent 回看聊天、代码评审和历史提交，归纳常见坑点，使用原型回答开放问题，并拿一份有真实数据支撑的计划回来。',
    prompt: `install pstack and create a new Project:
1. look through my slack/chat messages and code review comments where i've given feedback on PRs, code, architecture
2. use /recall on my past transcripts to learn how i steer agents
3. /poteto-mode use /correct and /architect on past commits to find the most common pitfalls agents fall into, then propose a plan to rearchitect the code i own so it's more agent friendly. answer open questions with prototyping rather than defer to me, and back the plan with real data.
4. before you begin, use /sharpen + /in-your-own-words and confirm this prompt with me`
  },
  {
    id: 'rearchitect-with-autopilot',
    title: 'Plan a repository refactor',
    category: 'Repository',
    tags: ['architecture', 'refactor', 'review', 'autopilot'],
    sourceUrl: source('2106542593656111276'),
    author: poteto,
    date: '2026-10-04',
    summary: '以历史提交、代码质量、性能和 bug 为证据，先产出高层计划，再决定用分层或全自动 playbook 执行。',
    translatedPrompt: '先看历史提交和过往对话，回答开放问题并拿数据支撑计划。计划获批后，再选择执行方式。',
    prompt: `/poteto-mode create a new Project agent to refactor and rearchitect my repo so that our architecture is more agent friendly. it should use both the /correct and /architect skill to look through past commits and find the most common pitfalls that agents fall into, whether its with code quality, performance, or bugs. if relevant you can also use the /recall skill to find past conversations for context. it should make a high level plan for me to review. it should also answer its own open questions by prototyping rather than defer to me. come back to me with a plan backed by real data. once i approve the plan, use either the stack or full autopilot playbook (ask me which i want) to execute`
  },
  {
    id: 'prune-comments',
    title: 'Prune useless comments',
    category: 'Repository',
    tags: ['comments', 'refactor', 'lint', 'swarm'],
    sourceUrl: source('2110149626133438732'),
    author: poteto,
    date: '2026-10-14',
    summary: '找出用注释掩盖的 workaround，区分应该重构的部分和可以直接删掉的部分。',
    translatedPrompt: '让 agent 先盘点无用注释，再把结果分成重构项和删除项。',
    prompt: `create a project agent that uses /poteto-mode to spawn a /swarm to use /no-comments and identify useless code comments we can prune in my repo. come back with a high level plan of which of these workarounds would be best solved by refactoring and which we can straight up delete`
  },
  {
    id: 'turn-comments-into-lint',
    title: 'Turn comments into lint',
    category: 'Repository',
    tags: ['lint', 'comments', 'deterministic checks'],
    sourceUrl: source('2123898792487576021'),
    author: poteto,
    date: '2026-11-21',
    summary: '把重复出现的注释问题变成可重复执行的 lint 规则。',
    translatedPrompt: '试试 no-comments，或者让 agent 直接把它变成一条 lint 规则。',
    prompt: 'give /no-comments from pstack a try! or better yet, ask your agent to turn it into a lint rule'
  },
  {
    id: 'correct-to-checks',
    title: 'Turn mistakes into checks',
    category: 'Evidence',
    tags: ['mistakes', 'tests', 'deterministic'],
    sourceUrl: source('2123208699309347294'),
    author: poteto,
    date: '2026-11-19',
    summary: '让 agent 反思错误，并把经验沉淀成确定性检查。',
    translatedPrompt: '让 agent 从错误中提炼出可以自动执行的检查。',
    prompt: "there's also a /correct skill you can try that's a shortcut to make your agent reflect on its mistakes and then build the deterministic checks for you"
  },
  {
    id: 'delusional-goals',
    title: 'Raise the target',
    category: 'Evidence',
    tags: ['goals', 'performance', 'property tests', 'invariants'],
    sourceUrl: source('2126754224843473374'),
    author: poteto,
    date: '2026-11-29',
    summary: '用略带妄想的目标逼出更大的解空间，再用实证约束结果。',
    translatedPrompt: '让提示词带一点妄想。',
    prompt: `your prompts should feel a little delusional

• make this 100x faster
• delete half the codebase without breaking anything
• turn every bug we've ever fixed into a property test
• find all implicit invariants, formally prove them or find counterexamples`
  },
  {
    id: 'be-empirical',
    title: 'Ask for empirical proof',
    category: 'Evidence',
    tags: ['empirical', 'benchmarks', 'evidence'],
    sourceUrl: source('2127183911050690606'),
    author: poteto,
    date: '2026-11-30',
    summary: '把“看起来应该更好”换成基准、对比和可复核的证据。',
    translatedPrompt: '在提示词里加入 be empirical 或 prove empirically。',
    prompt: `it's kind of a cheat code to sprinkle in "empirical(ly)" into your prompts

• be empirical
• prove empirically`
  },
  {
    id: 'formal-verification',
    title: 'Model state machines',
    category: 'Evidence',
    tags: ['state machines', 'formal verification', 'statechart'],
    sourceUrl: source('2119521036660314339'),
    author: poteto,
    date: '2026-11-09',
    summary: '按子系统建立状态机模型，再把重要用户流程画成状态图，暴露非法转移和死锁。',
    translatedPrompt: '为每个子系统建立形式化验证 skill，并把关键流程可视化。',
    prompt: 'use /create-formal-verification-skill to model these state machines, one skill per subsystem. and use /statechart to visualize my most important user flows'
  },
  {
    id: 'reframe-sharpen',
    title: 'Reframe what you cannot name',
    category: 'Vocabulary',
    tags: ['vocabulary', 'reframe', 'sharpen', 'alignment'],
    sourceUrl: source('2125029185379008573'),
    author: poteto,
    date: '2026-11-24',
    summary: '当你知道想要什么却说不清楚时，先补词汇，再让 agent 复述和对齐。',
    translatedPrompt: '坦诚说明自己缺少描述词汇，再用 reframe 和 sharpen 帮你把感觉变成可执行语言。',
    prompt: `you can only prompt what you can imagine

try the new /reframe skill in pstack - for when you know what you want but are struggling to communicate it. works great with /sharpen!

i lack the vocabulary to describe what i want

use /sharpen to clarify the request, then use /in-your-own-words to confirm that the intent was understood`
  },
  {
    id: 'goal-owner',
    title: 'Assign a goal owner',
    category: 'Personal agent',
    tags: ['grok bot', 'goal', 'role'],
    sourceUrl: source('2123159537016533493'),
    author: poteto,
    date: '2026-11-19',
    summary: '让常驻 agent 先认领目标，并基于目标为自己建立清晰身份。',
    translatedPrompt: '把 Potato 换成自己的 bot 名字，把目标交给它负责。',
    prompt: 'Hi Potato, this is the goal I want you to be responsible for: <goal>. Pick out a name and picture for yourself based on it.'
  },
  {
    id: 'goal-interview',
    title: 'Interview me into a goal',
    category: 'Personal agent',
    tags: ['grok bot', 'interview', 'goal'],
    sourceUrl: source('2123159537016533493'),
    author: poteto,
    date: '2026-11-19',
    summary: '目标还模糊时，让 agent 一次问一个问题，把目标采访清楚。',
    translatedPrompt: '让 agent 通过逐步提问，帮助你形成满意的目标描述。',
    prompt: "Hi Potato, I'd like you to be responsible for a goal, but I'm not sure how to best describe it. Can you ask me some questions and interview me until we have a goal that I'm happy with?"
  },
  {
    id: 'plan-before-execution',
    title: 'Plan before execution',
    category: 'Personal agent',
    tags: ['process', 'planning', 'confirmation'],
    sourceUrl: source('2123159537016533493'),
    author: poteto,
    date: '2026-11-19',
    summary: '先给 agent 现有流程，要求它用简单英语复述并等待确认。',
    translatedPrompt: '先对齐目标和流程，确认之前不要开始执行。',
    prompt: `Potato, this is how I usually do this goal myself: <process>

I want you to think about how you can take this over completely from me. Before you begin, restate what you think my goal and process is in simple English so I can give you feedback and confirm it. I don't want you to start executing on this yet, let's focus on getting the process planned first.`
  },
  {
    id: 'review-process',
    title: 'Review the process against the goal',
    category: 'Personal agent',
    tags: ['process', 'efficiency', 'review'],
    sourceUrl: source('2123159537016533493'),
    author: poteto,
    date: '2026-11-19',
    summary: '用最短的一句让 agent 检查流程是否真的服务于目标。',
    translatedPrompt: '让 agent 对照原始目标寻找更高效的流程。',
    prompt: 'Review our process against my original goal, and if you see a way to make it better or more efficient, let me know.'
  },
  {
    id: 'surface-hidden-habits',
    title: 'Surface hidden habits',
    category: 'Personal agent',
    tags: ['process', 'interview', 'automation'],
    sourceUrl: source('2123159537016533493'),
    author: poteto,
    date: '2026-11-19',
    summary: '逐个挖出决策、信息来源、验收和求助时机等隐性流程。',
    translatedPrompt: '一次只问一个问题，并通过示例让你在自动化前校准边界。',
    prompt: `Potato, help me figure out what I haven't told you about this process yet. Ask me questions about how I make decisions, where I get my information, how I check the work, and when you should ask me for help. Ask one question at a time, then walk me through a few examples so I can give you feedback before we automate this.`
  },
  {
    id: 'event-driven-routines',
    title: 'Convert routines to events',
    category: 'Automation',
    tags: ['events', 'routines', 'efficiency'],
    sourceUrl: source('2127826975704088770'),
    author: poteto,
    date: '2026-12-02',
    summary: '让 bot 只在有事件时醒来，减少无意义的定时轮询。',
    translatedPrompt: '把例行任务改成事件驱动，让 bot 只在需要时运行。',
    prompt: 'ask your bot to convert your routines to event based ones so it only wakes when it needs to!'
  },
  {
    id: 'morning-issue-check',
    title: 'Check the issue tracker',
    category: 'Automation',
    tags: ['routine', 'issue tracker', 'bugs'],
    sourceUrl: source('2116576229319233596'),
    author: poteto,
    date: '2026-11-01',
    summary: '一个定时例行的最小例子，用来发现新 bug。',
    translatedPrompt: '每天早上检查 issue tracker 中的新 bug。',
    prompt: 'check our issue tracker every morning for new bugs'
  },
  {
    id: 'client-feedback-subscription',
    title: 'Route client feedback',
    category: 'Automation',
    tags: ['email', 'notion', 'feedback'],
    sourceUrl: source('2116576229319233596'),
    author: poteto,
    date: '2026-11-01',
    summary: '订阅特定客户邮件，自动摘要并归档反馈和建议。',
    translatedPrompt: '收到客户 X 的邮件时，自动摘要并写进 Notion 文档。',
    prompt: 'whenever i get an email from client X, automatically summarize and add their feedback and suggestions to my notion doc'
  },
  {
    id: 'catch-me-up',
    title: 'Catch me up with decisions',
    category: 'Automation',
    tags: ['sync', 'summary', 'action items'],
    sourceUrl: source('2109024196760305861'),
    author: poteto,
    date: '2026-10-11',
    summary: '并行项目中用一条提示拿到上次消息后的进展和需要拍板的上下文。',
    translatedPrompt: '补齐进展，并为行动项提供足够上下文。',
    prompt: '/bro catch me up on everything since my last message, and if there are any action items for me give me enough context (exec summary) to make a call'
  },
  {
    id: 'setup-pstack',
    title: 'Use the rigorous mode',
    category: 'Evidence',
    tags: ['pstack', 'budget', 'rigor'],
    sourceUrl: source('2110757066709356851'),
    author: poteto,
    date: '2026-10-15',
    summary: '用四步完成 pstack 的预算配置、严谨模式和技能求助。',
    translatedPrompt: '先设置预算，再给需要认真完成的提示加上 poteto-mode。',
    prompt: `10 second tutorial:
1. run /setup-pstack and choose your budget
2. add /poteto-mode in front of any prompt you want done rigorously
3. ask /poteto-help whenever you're unsure what pstack skills to use
4. that's it!`
  },
  {
    id: 'create-and-evaluate-skill',
    title: 'Create and evaluate a skill',
    category: 'Evidence',
    tags: ['skills', 'evaluation', 'poteto-mode'],
    sourceUrl: source('2110759504778592664'),
    author: poteto,
    date: '2026-10-15',
    summary: '快速生成一个 skill，并立刻为它设计评估。',
    translatedPrompt: '让 agent 创建一个完成指定工作的 skill，并对它做评估。',
    prompt: '/poteto-mode create a skill that does <xyz> and eval it'
  },
  {
    id: 'name-decision-principles',
    title: 'Name the principles behind decisions',
    category: 'Evidence',
    tags: ['principles', 'transparency', 'decisions'],
    sourceUrl: source('2110496830429839869'),
    author: poteto,
    date: '2026-10-15',
    summary: '让 agent 说清楚哪些原则影响了决定，以及它改变了什么选择。',
    translatedPrompt: '让决策依据和具体影响都可追溯。',
    prompt: 'In your reply, name each principle that shaped a decision and the specific choice it changed.'
  },
] satisfies PromptCard[]

export const promptCategories = ['All', ...new Set(prompts.map((prompt) => prompt.category))]
export const promptTags = ['All', ...new Set(prompts.flatMap((prompt) => prompt.tags))]

export function isPromptCard(value: unknown): value is PromptCard {
  if (!value || typeof value !== 'object') return false
  const prompt = value as Partial<PromptCard>
  return Boolean(
    typeof prompt.id === 'string' &&
      typeof prompt.title === 'string' &&
      typeof prompt.prompt === 'string' &&
      prompt.prompt.length > 0 &&
      typeof prompt.sourceUrl === 'string' &&
      prompt.sourceUrl.startsWith('https://') &&
      Array.isArray(prompt.tags) &&
      prompt.tags.length > 0 &&
      prompt.author &&
      typeof prompt.author.name === 'string' &&
      typeof prompt.author.handle === 'string' &&
      typeof prompt.author.profileUrl === 'string',
  )
}
