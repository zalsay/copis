export const DEFAULT_COPIS_BACKEND_URL = 'https://pie.meetlife.com.cn/pi-api'
export const DEFAULT_MODEL_REQUEST_URL = 'https://pie.meetlife.com.cn/model-request'
export const MODEL_BASE_URL_ENV = 'WORKING_AGENT_MODEL_BASE_URL'
export const MODEL_REQUEST_BASE_URL_ENV = 'COPIS_MODEL_REQUEST_BASE_URL'

function trimTrailingSlashes(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

export function resolveCopisBackendEndpoints(options: {
  configuredBackendUrl?: string
  configuredModelBaseUrl?: string
} = {}): { backendUrl: string; modelBaseUrl: string } {
  const environmentBackendUrl = trimTrailingSlashes(process.env.COPIS_BACKEND_URL ?? '')
  const backendOverride = trimTrailingSlashes(options.configuredBackendUrl ?? '')
  const backendUrl = backendOverride || environmentBackendUrl || DEFAULT_COPIS_BACKEND_URL
  const environmentModelUrl = !backendOverride || backendOverride === environmentBackendUrl
    ? process.env[MODEL_REQUEST_BASE_URL_ENV]?.trim() || process.env[MODEL_BASE_URL_ENV]?.trim()
    : undefined
  const defaultModelUrl = backendUrl === DEFAULT_COPIS_BACKEND_URL
    ? DEFAULT_MODEL_REQUEST_URL
    : `${backendUrl}/api/internal/working-model`

  return {
    backendUrl,
    modelBaseUrl: trimTrailingSlashes(options.configuredModelBaseUrl?.trim() || environmentModelUrl || defaultModelUrl),
  }
}
