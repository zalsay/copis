const pages = new Set(['bots', 'groups', 'schedules'])

export function isTeamSettingsPage(page) {
  return pages.has(page)
}

export function teamSettingsRoute(page, id = null) {
  if (page === undefined || page === 'overview' || page === 'team') return { page: 'bots', id: null }
  return isTeamSettingsPage(page) ? { page, id } : null
}
