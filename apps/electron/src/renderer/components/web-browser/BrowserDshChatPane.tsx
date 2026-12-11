import { useAtomValue, useSetAtom } from 'jotai'
import { useCallback } from 'react'
import { X } from 'lucide-react'
import { dshCordisStatusAtom } from '@/atoms/app-mode'
import { browserDshPaneHostAtom, browserDshSessionPendingAtom } from '@/atoms/dsh-navigation'
import { Button } from '@/components/ui/button'

export function BrowserDshChatPane({ onClose }: { onClose: () => void }) {
  const status = useAtomValue(dshCordisStatusAtom)
  const preparing = useAtomValue(browserDshSessionPendingAtom)
  const setHost = useSetAtom(browserDshPaneHostAtom)
  const attachHost = useCallback((host: HTMLDivElement | null) => setHost(host), [setHost])

  return (
    <aside aria-label="网页 DSH 对话" className="flex w-[45%] min-w-0 max-w-[600px] shrink-0 flex-col border-l border-border bg-background">
      <div className="flex shrink-0 items-center justify-between px-3 py-1">
        <span className="truncate text-sm font-medium text-foreground">网页对话 · DSH</span>
        <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="关闭网页 DSH 对话" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <div ref={attachHost} className="relative min-h-0 flex-1">
        {(preparing || !status.running || !status.url) && (
          <p role="status" className="p-4 text-sm text-foreground dark:text-muted-foreground">
            {status.error ? 'DSH 暂不可用，请回到首页重试启动。' : '正在准备网页对话…'}
          </p>
        )}
      </div>
    </aside>
  )
}
