import * as React from 'react'
import { AlertCircle, CheckCircle2, Loader2, PackageCheck } from 'lucide-react'
import { CopisAppLogo } from '@/lib/model-logo'
import { detectIsWindows, WINDOW_CONTROLS_INSET_RIGHT } from '@/lib/platform'
import { cn } from '@/lib/utils'

interface ComponentPreparationPageProps {
  label: string
  title: string
  description: string
  phaseLabel?: string
  progressLabel: string
  progressDetail: string
  percent?: number
  busy: boolean
  failed?: boolean
  nativeTitleBar?: boolean
  children: React.ReactNode
}

export function ComponentPreparationPage({
  label, title, description, phaseLabel, progressLabel, progressDetail,
  percent, busy, failed, nativeTitleBar, children,
}: ComponentPreparationPageProps): React.ReactElement {
  return (
    <main
      className={cn('flex min-h-0 overflow-auto bg-background text-foreground', nativeTitleBar ? 'h-dvh' : 'h-full')}
      aria-busy={busy}
      aria-label={label}
    >
      <div className="flex min-h-full w-full flex-col px-6 pb-10 pt-0 sm:px-10">
        {!nativeTitleBar && (
          <div className="relative -mx-6 h-[35px] shrink-0 bg-[hsl(var(--sidebar-surface))] sm:-mx-10">
            <div
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-y-0 left-0 titlebar-drag-region',
                detectIsWindows() ? WINDOW_CONTROLS_INSET_RIGHT : 'right-0',
              )}
            />
          </div>
        )}

        <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center py-10 sm:py-14">
          <header className="flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <img src={CopisAppLogo} alt="Copis" className="size-11 rounded-xl shadow-sm" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Copis</p>
                <p className="mt-1 text-sm text-muted-foreground">正在准备本地能力</p>
              </div>
            </div>
            <div className="max-w-xl">
              {phaseLabel && (
                <p className={cn('text-sm font-medium', failed ? 'text-destructive' : 'text-primary')}>{phaseLabel}</p>
              )}
              <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
            </div>
          </header>

          <div className="mt-10 space-y-3" aria-live="polite">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className={cn('truncate text-sm font-medium', failed ? 'text-destructive' : 'text-foreground')}>{progressLabel}</p>
                <p className="mt-1 min-h-5 text-xs tabular-nums text-muted-foreground">{progressDetail}</p>
              </div>
              {percent !== undefined && (
                <strong className={cn('shrink-0 text-2xl tabular-nums', failed ? 'text-destructive' : 'text-foreground')}>{percent}%</strong>
              )}
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
              role="progressbar"
              aria-label="本地能力准备进度"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-300 ease-out',
                  failed ? 'bg-destructive' : 'bg-primary',
                  percent === undefined && (busy ? 'w-1/3 motion-safe:animate-pulse' : 'w-0'),
                )}
                style={{ width: percent === undefined ? undefined : `${percent}%` }}
              />
            </div>
          </div>

          {children}
        </section>
      </div>
    </main>
  )
}

interface ComponentPreparationRowProps {
  displayName: string
  description: string
  detail: string
  state: 'waiting' | 'working' | 'ready' | 'failed'
}

export function ComponentPreparationRow({ displayName, description, detail, state }: ComponentPreparationRowProps): React.ReactElement {
  const Icon = { failed: AlertCircle, ready: CheckCircle2, working: Loader2, waiting: PackageCheck }[state]
  const iconColor = { failed: 'text-destructive', ready: 'text-primary', working: 'animate-spin text-primary', waiting: 'text-muted-foreground' }[state]

  return (
    <div className="flex min-w-0 items-start gap-3 rounded-lg bg-card p-4 shadow-sm ring-1 ring-border/60">
      <Icon className={cn('mt-0.5 size-4 shrink-0', iconColor)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm font-medium">{displayName}</p>
          <span className="text-[11px] text-muted-foreground">必要</span>
        </div>
        <p className={cn('mt-1 truncate text-xs', state === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>{detail}</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}
