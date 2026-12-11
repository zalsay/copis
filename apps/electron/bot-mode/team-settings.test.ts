import { describe, expect, test } from 'bun:test'
import { isTeamSettingsPage, teamSettingsRoute } from './team-settings.mjs'

describe('Bot 模式的团队设置', () => {
  test('打开设置或旧版首页入口时进入团队的 Bot 列表', () => {
    expect(teamSettingsRoute()).toEqual({ page: 'bots', id: null })
    expect(teamSettingsRoute('overview', 'new')).toEqual({ page: 'bots', id: null })
    expect(teamSettingsRoute('team')).toEqual({ page: 'bots', id: null })
  })

  test('从 Bot、群聊和定时任务进入团队设置时保留目标', () => {
    expect(teamSettingsRoute('bots', 'new')).toEqual({ page: 'bots', id: 'new' })
    expect(teamSettingsRoute('groups', 'team-1')).toEqual({ page: 'groups', id: 'team-1' })
    expect(teamSettingsRoute('schedules', 'bot:bot-1')).toEqual({ page: 'schedules', id: 'bot:bot-1' })
  })

  test('搜索和旧链接无法打开团队以外的设置', () => {
    for (const page of ['account', 'general', 'appearance', 'models', 'connectors', 'plugins', 'usage', 'about', 'shortcuts', 'dsh']) {
      expect(isTeamSettingsPage(page)).toBe(false)
      expect(teamSettingsRoute(page, 'plugins')).toBeNull()
    }
  })
})
