export const MAIN_ASSISTANT = { name: '主管', role: '主管所有小助理' }

export function assistantCopy(template) {
  return template
    .replace(/\bDS[ -]Bot\b/g, 'Copis 助理')
    .replace(/\bMain Bots?\b/g, '主助理')
    .replace(/\bBots?\b/g, '助理')
    .replace(/(\p{Script=Han}) (?=助理)/gu, '$1')
    .replace(/助理 (?=\p{Script=Han})/gu, '助理')
}

const ORIGINAL_CHIEF_GREETING = '你好，我会帮你统筹 Bot 团队；需要做决定或协调任务时，随时来找我。你想先让团队帮你做什么？'
const CHIEF_GREETING = assistantCopy(ORIGINAL_CHIEF_GREETING)
export const CHIEF_PROJECT_GUIDANCE = '你也可以把创造模式里的项目迁移到助理模式。告诉我项目名，我可以为它创建专属助理，并继续使用原项目目录。'

export function appendChiefProjectGuidance(text) {
  if (text.trim() !== ORIGINAL_CHIEF_GREETING && text.trim() !== CHIEF_GREETING) return text
  return `${CHIEF_GREETING}\n\n${CHIEF_PROJECT_GUIDANCE}`
}

export function migrateMainAssistant(state) {
  const primary = state.bots[state.mainBotIds[0]]
  if (primary?.name !== 'Chief' || primary.role !== 'Chief of Staff') return false
  if (Object.values(state.bots).some(bot => bot?.name?.trim() === MAIN_ASSISTANT.name)) return false
  Object.assign(primary, MAIN_ASSISTANT)
  return true
}

/**
 * 一次性将旧版主助理默认鲸鱼头像迁移为 Mais SVG 图标，
 * 并在内置图标更新时同步刷新仍在使用旧版内置图标的主助理（不覆盖用户自定义头像）。
 */
export function migrateMainAssistantIcon(state, iconDataUrl) {
  if (typeof iconDataUrl !== 'string' || iconDataUrl === '') return false
  if (state?.copisMainIcon === iconDataUrl) return false
  const primary = state?.bots?.[state?.mainBotIds?.[0]]
  if (!primary) return false

  const firstMigration = state.copisMainIconStored !== true
  const isDefaultLook = !primary.avatar?.image && (!primary.avatar?.shape || primary.avatar.shape === 'whale')
  const isPreviousBuiltInIcon = typeof primary.avatar?.image === 'string' && (
    primary.avatar.image === state.copisMainIcon
    || (state.copisMainIcon === undefined && primary.avatar.image.startsWith('data:image/svg+xml;base64,'))
  )

  if ((firstMigration && isDefaultLook) || isPreviousBuiltInIcon) {
    primary.avatar = { ...(primary.avatar ?? {}), image: iconDataUrl }
  }
  state.copisMainIconStored = true
  state.copisMainIcon = iconDataUrl
  return true
}
