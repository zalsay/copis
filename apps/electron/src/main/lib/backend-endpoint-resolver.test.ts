import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_COPIS_BACKEND_URL,
  resolveCopisBackendEndpoints,
} from './backend-endpoint-resolver'

describe('Copis 固定 API 入口', () => {
  test('正式后端使用 meetlife.com.cn', () => {
    expect(DEFAULT_COPIS_BACKEND_URL).toBe('https://pie.meetlife.com.cn/pi-api')
  })

  test('显式配置的模型地址独立于业务地址', () => {
    expect(resolveCopisBackendEndpoints({
      configuredBackendUrl: 'https://edu-api.example.test/',
      configuredModelBaseUrl: 'https://model.example.test/model-request/',
    })).toEqual({
      backendUrl: 'https://edu-api.example.test',
      modelBaseUrl: 'https://model.example.test/model-request',
    })
  })

  test('显式指定本地后端时仍支持旧 working-model 兼容入口', () => {
    expect(resolveCopisBackendEndpoints({
      configuredBackendUrl: 'http://127.0.0.1:9000/module/edu-api/',
    })).toEqual({
      backendUrl: 'http://127.0.0.1:9000/module/edu-api',
      modelBaseUrl: 'http://127.0.0.1:9000/module/edu-api/api/internal/working-model',
    })
  })
})
