import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseDocument } from 'yaml'
import { getSettingsPath } from './config-paths'
import {
  COPIS_WORKING_CHANNEL_ID,
  COPIS_WORKING_DEEPSEEK_CHANNEL_ID,
  COPIS_WORKING_EXPERT_MODEL_ID,
  COPIS_WORKING_ZHIPU_CHANNEL_ID,
  ZHIPU_DEFAULT_MODEL_ID,
  type WorkingCustomModel,
  type WorkingUser,
} from '@copis/shared'

let tempHome: string
const originalHome = process.env.HOME
const originalCopisDev = process.env.COPIS_DEV
const originalFetch = globalThis.fetch
let customVip = false
let customCredentialReadFails = false
const customModel: WorkingCustomModel = { id: 'example', name: '我的模型', modelId: 'test-model', protocol: 'anthropic-messages', baseUrl: 'https://example.com', thinkingLevel: 'high', apiKeyConfigured: true }
let customModels = [customModel]
mock.module('./working-model-catalog', () => ({
  getWorkingModelCatalogOwnerId: (user: WorkingUser | null) => user?.id,
  getWorkingModelCatalog: () => ({ models: customModels, categories: [] }),
  getWorkingCustomModelRuntime: (channelId: string) => {
    if (customCredentialReadFails) throw new Error('测试模拟钥匙串暂时不可读')
    return { model: customModels.find((model) => `copis-custom-${model.id}` === channelId)!, apiKey: `custom-test-key-${channelId}` }
  },
}))

mock.module('electron', () => ({
  app: {
    isPackaged: true,
    getPath: () => join(tempHome, 'Library', 'Application Support'),
  },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (value: string) => Buffer.from(value),
    decryptString: (value: Buffer) => value.toString('utf-8'),
  },
  nativeTheme: {
    themeSource: 'system',
    shouldUseDarkColors: false,
    on: () => {},
  },
  shell: {
    openExternal: async () => undefined,
  },
}))

mock.module('./working-api-service', () => ({
  getWorkingApiClient: () => ({ baseUrl: 'http://127.0.0.1:9000', getCachedUser: () => ({ id: '42', isVip: customVip }) }),
}))

mock.module('./http-api-server', () => ({
  getHttpApiInternalToken: () => 'test-internal-token',
}))

describe('dsh-model-config', () => {
  let modelConfigModule: typeof import('./dsh-model-config')
  let channelManagerModule: typeof import('./channel-manager')

  test('Given 助理曾使用其他渠道 When 同步模型 Then 助理只注册 Working auto，创造模式仍可选 export', async () => {
    const botHome = join(tempHome, 'bot-auto')
    const legacy = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_DEEPSEEK_CHANNEL_ID })
    modelConfigModule.applyDshModelConfig(legacy, botHome, 'ds-bot')
    const config = await modelConfigModule.syncCopisModelConfigToDsh({
      dshRootDir: botHome,
      profile: 'ds-bot',
      channelId: COPIS_WORKING_CHANNEL_ID,
      modelId: COPIS_WORKING_EXPERT_MODEL_ID,
    })
    const settings = parseDocument(readFileSync(join(botHome, 'settings.yaml'), 'utf8')).toJS()
    const patch = parseDocument(readFileSync(join(botHome, 'profiles', 'ds-bot', 'cordis.patch.yml'), 'utf8')).toJS()
    expect(config.defaultModelId).toBe('auto')
    expect(config.env.COPIS_DSH_WORKING_CAPABILITY).toBe('dsh-bot-test-capability')
    expect(Object.keys(settings['llm-pi-ai'].providers)).toEqual([COPIS_WORKING_CHANNEL_ID])
    expect(patch.find((entry: { id: string }) => entry.id === 'llm-pi-ai').config.providers[COPIS_WORKING_CHANNEL_ID]).toMatchObject({
      api: 'openai-responses',
      displayName: 'Copis 内置模型',
      baseURL: 'http://127.0.0.1:9000/api/internal/working-model/v1',
      models: [{ id: 'auto', name: 'AI分配' }],
      retryPolicy: { mode: 'normal', maxRetries: 0 },
    })
    expect(settings['agent-default-model']).toEqual({ provider: COPIS_WORKING_CHANNEL_ID, model: 'auto' })

    const creationConfig = await modelConfigModule.resolveDshUnifiedModelConfig({
      channelId: COPIS_WORKING_CHANNEL_ID,
      modelId: COPIS_WORKING_EXPERT_MODEL_ID,
    })
    expect(creationConfig.defaultModelId).toBe(COPIS_WORKING_EXPERT_MODEL_ID)
  })

  beforeAll(async () => {
    tempHome = mkdtempSync(join(tmpdir(), 'copis-test-dsh-model-'))
    process.env.HOME = tempHome
    process.env.COPIS_DEV = '1'
    process.env.DEEPSEEK_API_KEY = 'sk-test-deepseek-env'
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === 'http://127.0.0.1:9000/api/internal/dsh-model-capability') {
        expect(new Headers(init?.headers).get('X-Copis-Internal-Token')).toBe('test-internal-token')
        const request = JSON.parse(String(init?.body))
        if (Object.keys(request).length === 0) return Response.json({ capability: 'dsh-bot-test-capability' })
        expect(request).toEqual({ reasoningEffort: 'high' })
        return Response.json({ capability: 'dsh-test-capability' })
      }
      throw new Error(`未预期的 DSH capability 请求: ${String(input)}`)
    }) as typeof fetch

    modelConfigModule = await import('./dsh-model-config')
    channelManagerModule = await import('./channel-manager')
  })

  afterAll(() => {
    process.env.HOME = originalHome
    globalThis.fetch = originalFetch
    if (originalCopisDev === undefined) {
      delete process.env.COPIS_DEV
    } else {
      process.env.COPIS_DEV = originalCopisDev
    }
    rmSync(tempHome, { recursive: true, force: true })
  })

  test('Given 所有默认内建与自定义模型 When 同步 DSH Then 每个模型均显式声明 text + image 且重复同步不丢失', async () => {
    const dir = mkdtempSync(join(tempHome, 'vision-defaults-'))
    try {
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      for (let i = 0; i < 2; i++) {
        modelConfigModule.applyDshModelConfig(config, dir)
        const providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
        expect(Object.keys(providers)).toHaveLength(4)
        for (const provider of Object.values(providers) as { models: { input?: string[] }[] }[]) {
          for (const model of provider.models) expect(model.input).toEqual(['text', 'image'])
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('Given 模型显式指定输入类型 When 同步 DSH Then 保留模型级 input 而不被默认值覆盖', async () => {
    const dir = mkdtempSync(join(tempHome, 'vision-explicit-'))
    try {
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      Object.assign(config.models[0]!, { input: ['text'] })
      modelConfigModule.applyDshModelConfig(config, dir)
      const provider = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers['copis-custom-example']
      expect(provider.models[0].input).toEqual(['text'])
      expect(provider.reasoning).toBe('high')
      expect(provider.models[0].reasoningEfforts).toEqual({ high: 'high' })
      expect(config.models[0]).toMatchObject({ input: ['text'] })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('Given 官方 Profile 已有模型级输入声明且 legacy settings 已导入 When Copis 再同步 Then 保留该显式声明', async () => {
    const dir = mkdtempSync(join(tempHome, 'vision-profile-'))
    try {
      const profile = join(dir, 'profiles', 'copis')
      mkdirSync(profile, { recursive: true })
      writeFileSync(join(profile, 'cordis.patch.yml'), '- id: llm-pi-ai\n  config:\n    providers:\n      copis-custom-example:\n        models:\n          - id: test-model\n            input: [text]\n')
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      modelConfigModule.applyDshModelConfig(config, dir)
      let providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(providers['copis-custom-example'].models[0].input).toEqual(['text'])
      expect(providers['copis-working'].models[0].input).toEqual(['text', 'image'])
      // 调用方显式声明的能力应高于之前存储的覆盖值。
      Object.assign(config.models[0]!, { input: ['text', 'image'] })
      modelConfigModule.applyDshModelConfig(config, dir)
      providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(providers['copis-custom-example'].models[0].input).toEqual(['text', 'image'])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('Given legacy settings 中已有自定义模型输入声明 When 清理并重新注册自定义路由 Then 不丢失该声明', async () => {
    const dir = mkdtempSync(join(tempHome, 'vision-legacy-'))
    try {
      writeFileSync(join(dir, 'settings.yaml'), 'llm-pi-ai:\n  providers:\n    copis-custom-example:\n      models:\n        - id: test-model\n          input: [text]\n')
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      modelConfigModule.applyDshModelConfig(config, dir)
      const providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(providers['copis-custom-example'].models[0].input).toEqual(['text'])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('Given 单一路由无 providerConfigs 且空 input 表示默认 When 同步 DSH Then 同样默认支持 text + image', () => {
    const dir = mkdtempSync(join(tempHome, 'vision-single-route-'))
    try {
      modelConfigModule.applyDshModelConfig({
        providerRoute: 'copis', displayName: '自定义', defaultModelId: 'vision-fixture',
        protocol: 'openai-responses', baseURL: 'https://example.com/v1', apiKey: '', apiKeyEnv: '',
        models: [{ id: 'vision-fixture', name: '视觉模型', ...{ input: [] } }], env: {}, credentialsRefs: {},
      }, dir)
      const providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(providers.copis.models[0].input).toEqual(['text', 'image'])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('Given 自定义模型 When 同步 DSH Then 追加到末尾且非 VIP 也会保留模型，删除模型后清除凭据', async () => {
    const dir = join(tempHome, 'custom-models')
    customVip = false
    try {
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_CHANNEL_ID })
      modelConfigModule.applyDshModelConfig(config, dir)
      const providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(Object.keys(providers).at(-1)).toBe('copis-custom-example')
      expect(providers['copis-custom-example']).toMatchObject({ api: 'anthropic-messages', reasoning: 'high', models: [{ id: 'test-model', name: '我的模型' }] })
      const credentials = parseDocument(readFileSync(join(dir, '.credentials.yaml'), 'utf8')).toJS()
      expect(credentials.refs[providers['copis-custom-example'].apiKeyEnv]).toBe('custom-test-key-copis-custom-example')
      const selected = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      expect(selected.providerRoute).toBe('copis-custom-example')
      expect(selected.defaultModelId).toBe('test-model')
      expect(selected.env.COPIS_DSH_WORKING_CAPABILITY).toBe('dsh-test-capability')
      expect(JSON.stringify(selected.env)).not.toContain('custom-test-key')

      // 删除自定义模型后重新同步 DSH
      customModels = []
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_CHANNEL_ID }), dir)
      expect(readFileSync(join(dir, 'settings.yaml'), 'utf8')).not.toContain('copis-custom-example')
      expect(readFileSync(join(dir, '.credentials.yaml'), 'utf8')).not.toContain('custom-test-key')
    } finally {
      customModels = [customModel]
      customVip = false
    }
  })

  test('Given VIP 保存多个同名 ID 的不同端点模型 When 修改并删除模型 Then 独立路由保留配置并移除旧凭据', async () => {
    const dir = join(tempHome, 'custom-model-updates')
    customVip = true
    customModels = [customModel, { ...customModel, id: 'responses', protocol: 'openai-responses', baseUrl: 'https://other.example/v1', thinkingLevel: 'low' }]
    try {
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-responses' })
      modelConfigModule.applyDshModelConfig(config, dir)
      const providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(Object.keys(providers).slice(-2)).toEqual(['copis-custom-example', 'copis-custom-responses'])
      expect(providers['copis-custom-responses']).toMatchObject({ api: 'openai-responses', baseURL: 'https://other.example/v1', reasoning: 'low' })
      expect(providers['copis-custom-responses'].apiKeyEnv).not.toBe(providers['copis-custom-example'].apiKeyEnv)
      customModels = []
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-responses' }), dir)
      expect(readFileSync(join(dir, 'settings.yaml'), 'utf8')).not.toContain('copis-custom-')
      expect(readFileSync(join(dir, '.credentials.yaml'), 'utf8')).not.toContain('custom-test-key')
    } finally {
      customModels = [customModel]
      customVip = false
    }
  })

  test('Given 自定义模型配置 xhigh 或关闭思考 When 写入 DSH Then 模型能力与默认思考深度一致', async () => {
    const dir = join(tempHome, 'custom-reasoning')
    customVip = true
    customModels = [
      { ...customModel, modelId: 'gpt-5.6-luna', protocol: 'openai-responses', thinkingLevel: 'xhigh' },
      { ...customModel, id: 'no-thinking', thinkingLevel: 'off' },
    ]
    try {
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' }), dir)
      const providers = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(providers['copis-custom-example'].reasoning).toBe('xhigh')
      expect(providers['copis-custom-example'].models[0].reasoningEfforts).toEqual({ xhigh: 'xhigh' })
      expect(providers['copis-custom-no-thinking'].reasoning).toBe('off')
      expect(providers['copis-custom-no-thinking'].models[0].reasoningEfforts).toBe(false)
    } finally {
      customModels = [customModel]
      customVip = false
    }
  })

  function readProfileProviders(dir: string) {
    const items = parseDocument(readFileSync(join(dir, 'profiles/copis/cordis.patch.yml'), 'utf8')).toJS()
    return items.find((item: any) => item.id === 'llm-pi-ai')?.config?.providers ?? {}
  }

  function writeProfileProviders(dir: string, providers: Record<string, unknown>) {
    const profile = join(dir, 'profiles/copis')
    mkdirSync(profile, { recursive: true })
    writeFileSync(join(profile, 'cordis.patch.yml'), JSON.stringify([{ id: 'llm-pi-ai', config: { providers } }]))
  }

  const nativeModel = { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', input: ['text', 'image'], contextWindow: 1000000 }
  const nativeProvider = { api: 'openai-responses', baseURL: 'https://native.example/v1', headers: { 'x-native': 'keep' }, models: [{ id: 'test-model', name: '原生同名模型', input: ['text'], contextWindow: 4096 }] }

  test('Given DSH 原生追加模型和独立 provider When 启动导入并连续重启同步 Then 模型及原生参数完整保留且与导入文档一致', async () => {
    const dir = mkdtempSync(join(tempHome, 'native-restart-'))
    try {
      writeProfileProviders(dir, { 'copis-custom-example': { models: [{ id: 'test-model', input: ['text'], maxOutputTokens: 1234 }, nativeModel], headers: { 'x-native': 'custom' } }, 'native-api': nativeProvider })
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      for (let restart = 0; restart < 3; restart++) {
        modelConfigModule.applyDshModelConfig(config, dir)
        const projected = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
        expect(projected['copis-custom-example'].models).toEqual([
          expect.objectContaining({ id: 'test-model', input: ['text'], maxOutputTokens: 1234 }), nativeModel,
        ])
        expect(projected['copis-custom-example'].headers).toEqual({ 'x-native': 'custom' })
        expect(projected['native-api']).toEqual(nativeProvider)
        expect(readProfileProviders(dir)).toEqual(projected)
        // 官方启动会把 legacy 文档重命名为 imported，下一次同步只能读取原生 Profile。
        renameSync(join(dir, 'settings.yaml'), join(dir, 'settings.yaml.imported'))
      }
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 不同 provider 使用同名模型 When 同步 Then 按完整路由分别保留各自能力而不全局去重', async () => {
    const dir = mkdtempSync(join(tempHome, 'same-id-'))
    try {
      writeProfileProviders(dir, { 'native-api': nativeProvider })
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' }), dir)
      const providers = readProfileProviders(dir)
      expect(providers['native-api'].models[0]).toEqual(nativeProvider.models[0])
      expect(providers['copis-custom-example'].models[0]).toMatchObject({ id: 'test-model', name: '我的模型', input: ['text', 'image'] })
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 用户在原生 Profile 删除附加模型及独立 provider When 旧 legacy 文档仍含旧值 Then 同步不得恢复已删除内容', async () => {
    const dir = mkdtempSync(join(tempHome, 'native-removal-'))
    try {
      writeProfileProviders(dir, { 'copis-custom-example': { models: [nativeModel] }, 'native-api': nativeProvider })
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' })
      modelConfigModule.applyDshModelConfig(config, dir)
      const profile = readProfileProviders(dir)
      profile['copis-custom-example'].models = profile['copis-custom-example'].models.filter((model: { id: string }) => model.id !== nativeModel.id)
      delete profile['native-api']
      writeProfileProviders(dir, profile)
      modelConfigModule.applyDshModelConfig(config, dir)
      const projected = parseDocument(readFileSync(join(dir, 'settings.yaml'), 'utf8')).toJS()['llm-pi-ai'].providers
      expect(projected['native-api']).toBeUndefined()
      expect(projected['copis-custom-example'].models.map((model: { id: string }) => model.id)).toEqual(['test-model'])
      expect(readProfileProviders(dir)).toEqual(projected)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given Copis 修改托管模型 ID When 下一轮同步 Then 仅移除之前托管的旧 ID 并保留原生附加模型', async () => {
    const dir = mkdtempSync(join(tempHome, 'managed-edit-'))
    try {
      writeProfileProviders(dir, { 'copis-custom-example': { models: [nativeModel] } })
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' }), dir)
      customModels = [{ ...customModel, modelId: 'renamed-model' }]
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' }), dir)
      const ids = readProfileProviders(dir)['copis-custom-example'].models.map((model: { id: string }) => model.id)
      expect(ids).toEqual(['deepseek-v4.1-flash', 'renamed-model'])
    } finally { customModels = [customModel]; rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 删除模型或撤销凭据 When 原生 Profile 仍有该托管路由及附加模型 Then 路由与托管密钥都移除而原生 provider 不受影响', async () => {
    for (const revokeOnly of [false, true]) {
      const dir = mkdtempSync(join(tempHome, 'managed-removal-'))
      try {
        writeProfileProviders(dir, { 'copis-custom-example': { models: [nativeModel] }, 'native-api': nativeProvider })
        modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_CHANNEL_ID }), dir)
        customModels = revokeOnly ? [{ ...customModel, apiKeyConfigured: false }] : []
        modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_CHANNEL_ID }), dir)
        expect(readProfileProviders(dir)['copis-custom-example']).toBeUndefined()
        expect(readProfileProviders(dir)['native-api']).toEqual(nativeProvider)
        expect(readFileSync(join(dir, '.credentials.yaml'), 'utf8')).not.toContain('custom-test-key')
        expect(readFileSync(join(dir, 'settings.yaml'), 'utf8')).not.toContain('copis-custom-example')
      } finally { customModels = [customModel]; rmSync(dir, { recursive: true, force: true }) }
    }
  })

  test('Given legacy 文档中的原生 provider 尚未导入 When 首次同步 Then 原样迁入 Profile 且同步记录只保存托管模型 ID', async () => {
    const dir = mkdtempSync(join(tempHome, 'legacy-native-'))
    try {
      writeFileSync(join(dir, 'settings.yaml'), JSON.stringify({ 'llm-pi-ai': { providers: { 'native-api': nativeProvider } } }))
      modelConfigModule.applyDshModelConfig(await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: 'copis-custom-example' }), dir)
      expect(readProfileProviders(dir)['native-api']).toEqual(nativeProvider)
      const state = readFileSync(join(dir, 'profiles/copis/copis-model-sync.json'), 'utf8')
      expect(JSON.parse(state).models['copis-custom-example']).toEqual(['test-model'])
      expect(state).not.toContain('custom-test-key')
      expect(state).not.toContain('example.com')
      expect(state).not.toContain('native-api')
      expect(existsSync(join(dir, 'profiles/copis/copis-model-sync.json.bak'))).toBe(false)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 原生 Profile 损坏 When 同步 Then 明确失败而不是用空配置覆盖并丢失模型', async () => {
    const dir = mkdtempSync(join(tempHome, 'invalid-profile-'))
    try {
      const profile = join(dir, 'profiles/copis');mkdirSync(profile, { recursive: true })
      const file = join(profile, 'cordis.patch.yml'), invalid = '- id: llm-pi-ai\n  config: [unterminated'
      writeFileSync(file, invalid)
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_CHANNEL_ID })
      expect(() => modelConfigModule.applyDshModelConfig(config, dir)).toThrow()
      expect(readFileSync(file, 'utf8')).toBe(invalid)
      expect(existsSync(join(dir, 'settings.yaml'))).toBe(false)
      expect(existsSync(join(dir, '.credentials.yaml'))).toBe(false)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 托管 ID 记录损坏 When 再同步 Then 停止写入而不是丢失所有权后恢复已删除模型', async () => {
    const dir = mkdtempSync(join(tempHome, 'invalid-sync-state-'))
    try {
      writeProfileProviders(dir, { 'native-api': nativeProvider })
      const profileFile = join(dir, 'profiles/copis/cordis.patch.yml')
      const before = readFileSync(profileFile, 'utf8')
      writeFileSync(join(dir, 'profiles/copis/copis-model-sync.json'), '{"version":1,"models":{"copis-custom-example":"invalid"}}')
      const config = await modelConfigModule.resolveDshUnifiedModelConfig({ channelId: COPIS_WORKING_CHANNEL_ID })
      expect(() => modelConfigModule.applyDshModelConfig(config, dir)).toThrow('DSH 模型同步记录无效')
      expect(readFileSync(profileFile, 'utf8')).toBe(before)
      expect(existsSync(join(dir, 'settings.yaml'))).toBe(false)
      expect(existsSync(join(dir, '.credentials.yaml'))).toBe(false)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 已配置密钥暂时不可读取 When 启动同步 Then 拒绝覆盖而不是当成模型或密钥已删除', async () => {
    const dir = mkdtempSync(join(tempHome, 'credential-unavailable-'))
    try {
      writeProfileProviders(dir, { 'copis-custom-example': { models: [nativeModel] } })
      const profile = join(dir, 'profiles/copis/cordis.patch.yml'), before = readFileSync(profile, 'utf8')
      customCredentialReadFails = true
      await expect(modelConfigModule.syncCopisModelConfigToDsh({ dshRootDir: dir, channelId: COPIS_WORKING_CHANNEL_ID })).rejects.toThrow('已停止同步')
      expect(readFileSync(profile, 'utf8')).toBe(before)
      expect(existsSync(join(dir, 'settings.yaml'))).toBe(false)
    } finally { customCredentialReadFails = false; rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 默认未配置渠道或 DeepSeek 内置渠道 When 统一解析模型配置 Then 默认生成 copis 自定义 provider 并映射 DeepSeek 闪电模型', async () => {
    const config = await modelConfigModule.resolveDshUnifiedModelConfig({
      channelId: COPIS_WORKING_DEEPSEEK_CHANNEL_ID,
    })

    expect(config.providerRoute).toBe(COPIS_WORKING_DEEPSEEK_CHANNEL_ID)
    expect(config.displayName).toBe('DeepSeek')
    expect(config.defaultModelId).toBe('deepseek-v4-flash')
    expect(config.protocol).toBe('openai-responses')
    expect(config.baseURL).toBe('http://127.0.0.1:9000/api/internal/working-model/v1')
    expect(config.apiKeyEnv).toBe('COPIS_DSH_WORKING_CAPABILITY')
    expect(config.env.COPIS_DSH_WORKING_CAPABILITY).toBe('dsh-test-capability')
    expect(config.credentialsRefs).toEqual({})
    expect(config.models.some((m) => m.id === 'deepseek-v4-flash')).toBe(true)
  })

  test('Given 选中 copis-working 渠道 When 统一解析模型配置 Then 自定义 provider 映射为 Working 端点与对应模型', async () => {
    const config = await modelConfigModule.resolveDshUnifiedModelConfig({
      channelId: COPIS_WORKING_CHANNEL_ID,
      modelId: COPIS_WORKING_EXPERT_MODEL_ID,
    })

    expect(config.providerRoute).toBe(COPIS_WORKING_CHANNEL_ID)
    expect(config.displayName).toBe('Copis 内置模型')
    expect(config.defaultModelId).toBe(COPIS_WORKING_EXPERT_MODEL_ID)
    expect(config.protocol).toBe('openai-responses')
    expect(config.baseURL).toContain('/api/internal/working-model/v1')
    expect(config.apiKey).toBe('dsh-test-capability')
    expect(config.models.map((m) => m.id)).toEqual(['fast', COPIS_WORKING_EXPERT_MODEL_ID, 'global'])
  })

  test('Given 选中 copis-working-zhipu 渠道 When 统一解析模型配置 Then 映射为智谱对应默认模型', async () => {
    const config = await modelConfigModule.resolveDshUnifiedModelConfig({
      channelId: COPIS_WORKING_ZHIPU_CHANNEL_ID,
    })

    expect(config.providerRoute).toBe(COPIS_WORKING_ZHIPU_CHANNEL_ID)
    expect(config.displayName).toBe('智谱 AI')
    expect(config.defaultModelId).toBe(ZHIPU_DEFAULT_MODEL_ID)
    expect(config.protocol).toBe('openai-responses')
    expect(config.apiKey).toBe('dsh-test-capability')
  })

  test('Given 用户添加的第三方 OpenAI 兼容渠道 When 统一解析模型配置 Then 自定义 provider 继承其端点、密钥与模型', async () => {
    // 动态添加一个测试渠道
    const channel = channelManagerModule.createChannel({
      name: 'Custom OpenCode',
      provider: 'openai',
      baseUrl: 'https://api.custom-ai.com/v1',
      apiKey: 'sk-custom-secret-key',
      enabled: true,
      models: [
        { id: 'custom-model-1', name: 'Custom Model 1', enabled: true },
        { id: 'custom-model-2', name: 'Custom Model 2', enabled: true },
      ],
    })

    const config = await modelConfigModule.resolveDshUnifiedModelConfig({
      channelId: channel.id,
      modelId: 'custom-model-2',
    })

    expect(config.providerRoute).toBe('copis')
    expect(config.displayName).toBe('Copis (Custom OpenCode)')
    expect(config.defaultModelId).toBe('custom-model-2')
    expect(config.protocol).toBe('openai-responses')
    expect(config.baseURL).toBe('https://api.custom-ai.com/v1')
    expect(config.apiKey).toBe('sk-custom-secret-key')
    expect(config.env.COPIS_API_KEY).toBe('sk-custom-secret-key')
    expect(config.credentialsRefs.COPIS_API_KEY).toBe('sk-custom-secret-key')
  })

  test('Given 已删除的外部渠道 When 统一解析模型配置 Then 回退到 Copis 内置 DeepSeek 而不写入 DeepSeek 官方配置', async () => {
    const config = await modelConfigModule.resolveDshUnifiedModelConfig({
      channelId: 'deleted-external-channel',
    })

    expect(config.providerRoute).toBe(COPIS_WORKING_DEEPSEEK_CHANNEL_ID)
    expect(config.displayName).toBe('DeepSeek')
    expect(config.baseURL).toBe('http://127.0.0.1:9000/api/internal/working-model/v1')
    expect(config.apiKeyEnv).toBe('COPIS_DSH_WORKING_CAPABILITY')
    expect(config.credentialsRefs).toEqual({})
  })

  test('Given 统一模型配置 When 执行 applyDshModelConfig Then settings.yaml、.credentials.yaml 与 cordis.patch.yml 均被正确写入且默认启用 copis provider', async () => {
    const testDshDir = mkdtempSync(join(tmpdir(), 'copis-test-dsh-apply-'))
    try {
      // 准备已有 .credentials.yaml 包含已有 grant
      const credFile = join(testDshDir, '.credentials.yaml')
      writeFileSync(credFile, 'version: 1\nrecords:\n  client-connection/browser-session:\n    kind: grant\n', 'utf-8')

      const config: import('./dsh-model-config').DshUnifiedModelConfig = {
        providerRoute: 'copis',
        displayName: 'Copis (DeepSeek)',
        defaultModelId: 'deepseek-v4-flash',
        protocol: 'openai-responses',
        baseURL: 'https://api.deepseek.com',
        apiKey: 'sk-apply-test-key',
        apiKeyEnv: 'COPIS_API_KEY',
        models: [
          { id: 'deepseek-v4-flash', name: 'DeepSeek-V4-Flash' },
          { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' },
        ],
        env: { COPIS_API_KEY: 'sk-apply-test-key', DEEPSEEK_API_KEY: 'sk-apply-test-key' },
        credentialsRefs: { COPIS_API_KEY: 'sk-apply-test-key', DEEPSEEK_API_KEY: 'sk-apply-test-key' },
      }

      modelConfigModule.applyDshModelConfig(config, testDshDir, 'copis')

      // 1. 验证 settings.yaml
      const settingsFile = join(testDshDir, 'settings.yaml')
      expect(existsSync(settingsFile)).toBe(true)
      const settingsDoc = parseDocument(readFileSync(settingsFile, 'utf-8')).toJS()
      expect(settingsDoc['agent-default-model']).toEqual({
        provider: 'copis',
        model: 'deepseek-v4-flash',
      })
      expect(settingsDoc['llm-pi-ai']?.providers?.copis).toBeDefined()
      expect(settingsDoc['llm-pi-ai'].providers.copis.displayName).toBe('Copis (DeepSeek)')
      expect(settingsDoc['llm-pi-ai'].providers.copis.api).toBe('openai-responses')
      expect(settingsDoc['llm-pi-ai'].providers.copis.baseURL).toBe('https://api.deepseek.com')
      expect(settingsDoc['llm-pi-ai'].providers.copis.apiKeyEnv).toBe('COPIS_API_KEY')

      // 2. 验证 .credentials.yaml
      const credDoc = parseDocument(readFileSync(credFile, 'utf-8')).toJS()
      expect(credDoc.version).toBe(1)
      expect(credDoc.records['client-connection/browser-session']?.kind).toBe('grant')
      expect(credDoc.refs.COPIS_API_KEY).toBe('sk-apply-test-key')
      expect(credDoc.refs.DEEPSEEK_API_KEY).toBe('sk-apply-test-key')

      // 3. 验证 cordis.patch.yml
      const patchFile = join(testDshDir, 'profiles', 'copis', 'cordis.patch.yml')
      expect(existsSync(patchFile)).toBe(true)
      const patchDoc = parseDocument(readFileSync(patchFile, 'utf-8')).toJS()
      expect(Array.isArray(patchDoc)).toBe(true)
      const defaultModelPatch = patchDoc.find((item: any) => item?.id === 'agent-default-model')
      expect(defaultModelPatch?.config?.provider).toBe('copis')
      expect(defaultModelPatch?.config?.model).toBe('deepseek-v4-flash')
      expect(patchDoc.find((item: any) => item?.id === 'llm-deepseek')?.disabled).toBe(true)
    } finally {
      rmSync(testDshDir, { recursive: true, force: true })
    }
  })

  test('Given settings.yaml 含重复 YAML 键 When 同步模型配置 Then 输出文档恢复为合法且唯一的配置', () => {
    const testDshDir = mkdtempSync(join(tmpdir(), 'copis-test-dsh-duplicate-settings-'))
    try {
      writeFileSync(join(testDshDir, 'settings.yaml'), [
        'llm-pi-ai:',
        '  providers:',
        '    copis-working-deepseek:',
        '      displayName: DeepSeek',
        '      defaultContextWindow: 990000',
        '      models: []',
        '      defaultContextWindow: 990000',
      ].join('\n') + '\n', 'utf-8')

      modelConfigModule.applyDshModelConfig({
        providerRoute: COPIS_WORKING_DEEPSEEK_CHANNEL_ID,
        displayName: 'DeepSeek',
        defaultModelId: 'deepseek-v4-flash',
        protocol: 'openai-responses',
        baseURL: 'http://127.0.0.1:9000/api/internal/working-model/v1',
        apiKey: 'capability',
        apiKeyEnv: 'COPIS_DSH_WORKING_CAPABILITY',
        models: [{ id: 'deepseek-v4-flash', name: '快速' }],
        env: { COPIS_DSH_WORKING_CAPABILITY: 'capability' },
        credentialsRefs: {},
      }, testDshDir, 'copis')

      const settingsFile = join(testDshDir, 'settings.yaml')
      const parsed = parseDocument(readFileSync(settingsFile, 'utf-8'))
      expect(parsed.errors).toHaveLength(0)
      expect(parsed.toJS()['llm-pi-ai'].providers['copis-working-deepseek'].defaultContextWindow).toBe(990_000)
    } finally {
      rmSync(testDshDir, { recursive: true, force: true })
    }
  })

  test('Given Copis 当前 Agent 默认配置 When 同步到 DSH Then settings 与 Cordis profile 均保存完整且无密钥的默认快照', () => {
    const testDshDir = mkdtempSync(join(tmpdir(), 'copis-test-dsh-defaults-'))
    const originalSettings = existsSync(getSettingsPath()) ? readFileSync(getSettingsPath(), 'utf-8') : undefined
    try {
      writeFileSync(getSettingsPath(), JSON.stringify({
        agentChannelId: 'channel-current',
        agentModelId: 'model-current',
        agentChannelIds: ['channel-current', 'channel-backup'],
        agentWorkspaceId: 'workspace-current',
        agentRuntime: 'pi',
        defaultMemoryPolicy: 'visible',
        windowsShellPreference: 'wsl',
        agentThinking: { type: 'enabled' },
        agentEffort: 'high',
        defaultOpenAIThinkingLevel: 'high',
        agentMaxBudgetUsd: 12.5,
        agentMaxTurns: 36,
        browserWorkflowEnabled: false,
        builtinMcpDisabledIds: ['filesystem'],
        builtinMcpEnabledIds: ['nano-banana'],
        gitAttributionEnabled: false,
      }), 'utf-8')

      modelConfigModule.applyDshModelConfig({
        providerRoute: 'copis',
        displayName: 'Copis Test',
        defaultModelId: 'model-current',
        protocol: 'openai-completions',
        baseURL: 'https://api.example.com/v1',
        apiKey: 'sk-must-not-be-in-defaults',
        apiKeyEnv: 'COPIS_API_KEY',
        models: [{ id: 'model-current', name: 'Current model' }],
        env: { COPIS_API_KEY: 'sk-must-not-be-in-defaults' },
        credentialsRefs: { COPIS_API_KEY: 'sk-must-not-be-in-defaults' },
      }, testDshDir, 'copis')

      const dshSettings = parseDocument(readFileSync(join(testDshDir, 'settings.yaml'), 'utf-8')).toJS()
      const expectedDefaults = {
        agent: {
          channelId: 'channel-current',
          modelId: 'model-current',
          channelIds: ['channel-current', 'channel-backup'],
          workspaceId: 'workspace-current',
          runtime: 'pi',
          thinking: { type: 'enabled' },
          effort: 'high',
          openAIThinkingLevel: 'high',
          maxBudgetUsd: 12.5,
          maxTurns: 36,
          permissionMode: 'bypassPermissions',
        },
        memoryPolicy: 'visible',
        windowsShellPreference: 'wsl',
        browserWorkflowEnabled: true,
        builtinMcp: {
          disabledIds: ['filesystem'],
          enabledIds: ['nano-banana'],
        },
        gitAttributionEnabled: false,
      }

      expect(dshSettings['copis-defaults']).toEqual(expectedDefaults)
      expect(JSON.stringify(dshSettings['copis-defaults'])).not.toContain('sk-must-not-be-in-defaults')

      const patchItems = parseDocument(readFileSync(join(testDshDir, 'profiles', 'copis', 'cordis.patch.yml'), 'utf-8')).toJS()
      expect(patchItems.find((item: { id?: string }) => item.id === 'copis-defaults')?.config).toEqual(expectedDefaults)
    } finally {
      if (originalSettings === undefined) {
        rmSync(getSettingsPath(), { force: true })
      } else {
        writeFileSync(getSettingsPath(), originalSettings, 'utf-8')
      }
      rmSync(testDshDir, { recursive: true, force: true })
    }
  })

  test('Given Copis Agent 默认设置更新 When 判断是否同步 DSH Then Agent 相关字段触发而纯 UI 字段不触发', () => {
    expect(modelConfigModule.shouldSyncDshCopisDefaults({ agentMaxTurns: 48 })).toBe(true)
    expect(modelConfigModule.shouldSyncDshCopisDefaults({ defaultMemoryPolicy: 'visible' })).toBe(true)
    expect(modelConfigModule.shouldSyncDshCopisDefaults({ builtinMcpEnabledIds: ['nano-banana'] })).toBe(true)
    expect(modelConfigModule.shouldSyncDshCopisDefaults({ themeMode: 'dark' })).toBe(false)
    expect(modelConfigModule.shouldSyncDshCopisDefaults({ mainWindowState: { width: 1200, height: 800, x: 0, y: 0, isMaximized: false } })).toBe(false)
  })

  test('Given Copis 思考设置 When 签发 DSH capability Then 使用与 Pi 一致的 Responses effort', () => {
    expect(modelConfigModule.resolveDshWorkingReasoningEffort({
      agentThinking: { type: 'disabled' },
      agentEffort: 'high',
    })).toBe('none')
    expect(modelConfigModule.resolveDshWorkingReasoningEffort({
      agentThinking: { type: 'adaptive' },
      agentEffort: 'high',
    })).toBe('high')
    expect(modelConfigModule.resolveDshWorkingReasoningEffort({
      agentThinking: { type: 'adaptive' },
      agentEffort: 'max',
    })).toBe('xhigh')
  })

  test('Given DSH Working capability When 生成 Composer 模型路由 Then 三组内建模型独立可选且 capability 不会持久化', () => {
    const providers = modelConfigModule.resolveDshWorkingProviderConfigs({
      baseURL: 'http://127.0.0.1:51730/api/internal/working-model/v1',
      capability: 'dsh-capability',
    })

    expect(providers.map((provider) => provider.providerRoute)).toEqual([
      'copis-working',
      'copis-working-deepseek',
      'copis-working-zhipu',
    ])
    expect(providers.find((provider) => provider.providerRoute === 'copis-working')?.models.map((model) => model.id))
      .toEqual(['fast', 'export', 'global'])
    expect(providers.find((provider) => provider.providerRoute === 'copis-working')?.models.map((model) => model.name))
      .toEqual([
        '快速(速度快，思考能力一般)',
        '专家(全球领先，知识面广，深度思考，消耗更多钻石)',
        '通识(通晓世界知识，适合教育、探索等场景)',
      ])
    expect(providers.find((provider) => provider.providerRoute === 'copis-working-deepseek')?.models.map((model) => model.id))
      .toEqual(['deepseek-v4-flash', 'deepseek-v4-pro'])
    expect(providers.find((provider) => provider.providerRoute === 'copis-working-deepseek')?.models.map((model) => model.name))
      .toEqual([
        '快速(v4 Flash，思考速度快，支持图片识别)',
        '专业(v4Pro，DeepSeek 最强模型，不支持图片识别)',
      ])
    expect(providers.find((provider) => provider.providerRoute === 'copis-working-deepseek')?.defaultContextWindow)
      .toBe(990_000)
    expect(providers.find((provider) => provider.providerRoute === 'copis-working')?.defaultContextWindow).toBeUndefined()
    expect(providers.find((provider) => provider.providerRoute === 'copis-working-zhipu')?.defaultContextWindow).toBeUndefined()
    expect(providers.find((provider) => provider.providerRoute === 'copis-working-zhipu')?.models.map((model) => model.id))
      .toEqual([ZHIPU_DEFAULT_MODEL_ID])
    expect(providers.find((provider) => provider.providerRoute === 'copis-working-zhipu')?.models.map((model) => model.name))
      .toEqual(['GLM 5.3 Flash(智谱家族性价比之王)'])
    expect(providers.map((provider) => provider.displayName)).toEqual([
      'Copis 内置模型',
      'DeepSeek',
      '智谱 AI',
    ])
    expect(providers.every((provider) => provider.apiKeyEnv === 'COPIS_DSH_WORKING_CAPABILITY')).toBe(true)
    expect(providers.every((provider) => provider.env.COPIS_DSH_WORKING_CAPABILITY === 'dsh-capability')).toBe(true)
    expect(providers.every((provider) => Object.keys(provider.credentialsRefs).length === 0)).toBe(true)
  })

  test('Given 旧版 copis 路由与 Working 默认模型 When 写入设置 Then Composer 仅保留三组内建模型且不落盘 capability', () => {
    const testDshDir = mkdtempSync(join(tmpdir(), 'copis-test-dsh-working-'))
    try {
      writeFileSync(join(testDshDir, 'settings.yaml'), `llm-pi-ai:\n  providers:\n    copis:\n      displayName: Copis (legacy)\n      api: openai-responses\n      baseURL: http://127.0.0.1:51730/api/internal/working-model/v1\n    deepseek:\n      displayName: DeepSeek 官方\n      api: openai-responses\n      baseURL: https://api.deepseek.com\n`, 'utf-8')
      const providers = modelConfigModule.resolveDshWorkingProviderConfigs({
        baseURL: 'http://127.0.0.1:51730/api/internal/working-model/v1',
        capability: 'dsh-capability-not-persisted',
      })
      modelConfigModule.applyDshModelConfig({
        providerRoute: COPIS_WORKING_DEEPSEEK_CHANNEL_ID,
        displayName: 'DeepSeek',
        defaultModelId: 'deepseek-v4-flash',
        protocol: 'openai-responses',
        baseURL: 'http://127.0.0.1:51730/api/internal/working-model/v1',
        apiKey: 'dsh-capability-not-persisted',
        apiKeyEnv: 'COPIS_DSH_WORKING_CAPABILITY',
        models: [{ id: 'deepseek-v4-flash', name: 'DeepSeek-V4-Flash' }],
        env: { COPIS_DSH_WORKING_CAPABILITY: 'dsh-capability-not-persisted' },
        credentialsRefs: {},
        providerConfigs: providers,
      } as any, testDshDir, 'copis')

      const settings = parseDocument(readFileSync(join(testDshDir, 'settings.yaml'), 'utf-8')).toJS()
      expect(Object.keys(settings['llm-pi-ai'].providers).sort()).toEqual([
        'copis-working',
        'copis-working-deepseek',
        'copis-working-zhipu',
      ])
      expect(settings['llm-pi-ai'].providers['copis-working'].apiKeyEnv).toBe('COPIS_DSH_WORKING_CAPABILITY')
      expect(settings['llm-pi-ai'].providers['copis-working-deepseek'].defaultContextWindow).toBe(990_000)
      expect(readFileSync(join(testDshDir, '.credentials.yaml'), 'utf-8')).not.toContain('dsh-capability-not-persisted')
    } finally {
      rmSync(testDshDir, { recursive: true, force: true })
    }
  })
})
