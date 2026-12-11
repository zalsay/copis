import * as React from 'react'
import type { FunctionalModuleName, FunctionalModuleProgressPayload } from '@copis/shared'
import { ComponentPreparationPage, ComponentPreparationRow } from './ComponentPreparationPage'
import { formatStartupBytes, getStartupModuleDetail, STARTUP_CORE_MODULE, type StartupModuleRow } from './functional-module-startup-ui'

const DSH_COMPONENT: StartupModuleRow = {
  name: 'dsh',
  displayName: '创造模式组件',
  description: '提供创造模式的本地运行环境',
}

interface EarlyStartupProgressPageProps {
  progresses: Partial<Record<FunctionalModuleName, FunctionalModuleProgressPayload>>
  needsDsh: boolean
}

export function EarlyStartupProgressPage({ progresses, needsDsh }: EarlyStartupProgressPageProps): React.ReactElement {
  const rows = needsDsh ? [DSH_COMPONENT, STARTUP_CORE_MODULE] : [STARTUP_CORE_MODULE]
  const active = needsDsh && progresses.dsh?.phase !== 'done' ? DSH_COMPONENT : STARTUP_CORE_MODULE
  const progress = progresses[active.name]
  const failed = progress?.phase === 'error'
  const ready = progress?.phase === 'done'
  const downloadPercent = progress?.phase === 'download' && progress.totalBytes && progress.downloadedBytes !== undefined
    ? Math.min(100, Math.floor(100 * progress.downloadedBytes / progress.totalBytes))
    : undefined
  const downloadDetail = progress?.phase === 'download'
    ? [formatStartupBytes(progress.downloadedBytes), formatStartupBytes(progress.totalBytes)].filter(Boolean).join(' / ')
    : ''
  let label = `正在检查 ${active.displayName}`
  if (progress?.phase === 'download') label = `正在下载 ${active.displayName}`
  else if (progress && progress.phase !== 'manifest') {
    label = failed ? progress.detail : ready ? '必要组件已就绪' : getStartupModuleDetail(progress)
  }

  return (
    <ComponentPreparationPage
      label="Copis 启动准备"
      title="正在准备 Copis"
      description="正在检查并准备本地能力，完成后会自动继续启动。"
      progressLabel={label}
      progressDetail={downloadDetail}
      percent={ready ? 100 : downloadPercent}
      busy={!failed && !ready}
      failed={failed}
      nativeTitleBar
    >
      <div className="mt-8 grid gap-3" aria-label="必要组件">
        {rows.map((row) => {
          const entry = progresses[row.name]
          const isActive = row === active
          const state = entry?.phase === 'done' ? 'ready' : entry?.phase === 'error' ? 'failed' : isActive ? 'working' : 'waiting'
          const detail = isActive && (!entry || entry.phase === 'manifest')
            ? '正在检查'
            : entry?.phase === 'error' ? '准备失败' : entry ? getStartupModuleDetail(entry) : '等待准备'
          return (
            <ComponentPreparationRow
              key={row.name}
              displayName={row.displayName}
              description={row.description}
              detail={detail}
              state={state}
            />
          )
        })}
      </div>
    </ComponentPreparationPage>
  )
}
