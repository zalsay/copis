import * as React from 'react'
import type { FunctionalModuleProgressPayload } from '@copis/shared'
import { ComponentPreparationPage, ComponentPreparationRow } from './ComponentPreparationPage'
import { formatStartupBytes, getStartupModuleDetail } from './functional-module-startup-ui'

const BOT_COMPONENT = '我的助理组件'
const NODE_COMPONENT = 'Node.js 运行环境'

interface BotRuntimeProgressPageProps {
  progresses: Partial<Record<string, FunctionalModuleProgressPayload>>
  needsNode: boolean
  needsBot: boolean
}

export function BotRuntimeProgressPage({ progresses, needsNode, needsBot }: BotRuntimeProgressPageProps): React.ReactElement {
  const bot = progresses['bot-runtime']
  const node = progresses['node-runtime']
  const active = bot ?? node
  const component = active?.name === 'node-runtime' ? NODE_COMPONENT : BOT_COMPONENT
  const phaseLabel = active?.phase === 'download'
    ? `正在下载 ${component}`
    : active ? getStartupModuleDetail(active) : '正在检查必要组件'
  const bytes = [formatStartupBytes(active?.downloadedBytes), formatStartupBytes(active?.totalBytes)].filter(Boolean).join(' / ')

  return (
    <ComponentPreparationPage
      label="我的助理组件准备"
      title="正在准备我的助理"
      description="组件准备完成后会自动打开我的助理。"
      progressLabel={phaseLabel}
      progressDetail={bytes || '正在确认安装状态'}
      percent={Math.round((active?.progress ?? 0) * 100)}
      busy
      nativeTitleBar
    >
      <div className="mt-8 grid gap-3" aria-label="必要组件">
        {needsNode && (
          <RuntimeComponentRow displayName={NODE_COMPONENT} description="为我的助理提供本地运行环境" progress={node} />
        )}
        <RuntimeComponentRow displayName={BOT_COMPONENT} description="提供助理团队与会话功能" progress={bot} installed={!needsBot} />
      </div>
    </ComponentPreparationPage>
  )
}

function RuntimeComponentRow({ displayName, description, progress, installed }: {
  displayName: string
  description: string
  progress?: FunctionalModuleProgressPayload
  installed?: boolean
}): React.ReactElement {
  const ready = installed || progress?.phase === 'done'
  return (
    <ComponentPreparationRow
      displayName={displayName}
      description={description}
      detail={progress ? getStartupModuleDetail(progress) : ready ? '已准备好' : '等待准备'}
      state={ready ? 'ready' : progress ? 'working' : 'waiting'}
    />
  )
}
