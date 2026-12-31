import { expect, it } from 'vite-plus/test'
import { Config } from '../src/config.ts'
import { Config as hostConfig } from '../src/index.ts'

it('shares one onboarding schema with the Host entry', () => {
  expect(hostConfig).toBe(Config)
  expect(Config({ contactSource: 'harness' }).contactSource).toBe('harness')
})
