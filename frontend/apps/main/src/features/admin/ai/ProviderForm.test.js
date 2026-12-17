// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'

const { getAIConfig, updateAIConfig, select } = vi.hoisted(() => ({
  getAIConfig: vi.fn(),
  updateAIConfig: vi.fn().mockResolvedValue({}),
  select: { choose: null }
}))
vi.mock('@/api', () => ({
  default: { getAIConfig, updateAIConfig, testAIConfig: vi.fn() }
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }))
vi.mock('@/composables/useEmitter.js', () => ({ useEmitter: () => ({ emit: vi.fn() }) }))
// The real Select renders through a portal; a stub lets the test pick a preset the way the dropdown does.
vi.mock('@shared-ui/components/ui/select/index.js', () => ({
  Select: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    setup(_, { emit, slots }) {
      select.choose = (value) => emit('update:modelValue', value)
      return () => h('div', slots.default?.())
    }
  },
  SelectTrigger: {
    setup:
      (_, { slots }) =>
      () =>
        h('div', slots.default?.())
  },
  SelectValue: { render: () => null },
  SelectContent: {
    setup:
      (_, { slots }) =>
      () =>
        h('div', slots.default?.())
  },
  SelectItem: {
    props: ['value'],
    setup:
      (props, { slots }) =>
      () =>
        h('div', { 'data-preset': props.value }, slots.default?.())
  }
}))

import ProviderForm from './ProviderForm.vue'

let app, el
const settle = async () => {
  for (let i = 0; i < 10; i++) await nextTick()
  await new Promise((r) => setTimeout(r, 0))
  for (let i = 0; i < 5; i++) await nextTick()
}
const mount = async (props, saved = {}) => {
  getAIConfig.mockResolvedValue({ data: { data: saved } })
  el = document.createElement('div')
  document.body.appendChild(el)
  app = createApp(ProviderForm, { type: 'completion', ...props })
  app.config.globalProperties.$t = (key) => key
  app.mount(el)
  await settle()
}
const submit = async () => {
  el.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
  await vi.waitFor(() => expect(updateAIConfig).toHaveBeenCalled())
}

afterEach(() => {
  app?.unmount()
  el?.remove()
  vi.clearAllMocks()
})

it('lists AI/ML API among the completion presets', async () => {
  await mount({ showCompletionFields: true })
  const item = el.querySelector('[data-preset="aimlapi"]')
  expect(item?.textContent.trim()).toBe('AI/ML API')
})

it('AI/ML API preset points the key at api.aimlapi.com only', async () => {
  await mount({ showCompletionFields: true })
  select.choose('aimlapi')
  await settle()
  await submit()

  expect(updateAIConfig).toHaveBeenCalledTimes(1)
  const [type, payload] = updateAIConfig.mock.calls[0]
  expect(type).toBe('completion')
  expect(payload.base_url).toBe('https://api.aimlapi.com/v1')
  expect(payload.model).toBe('openai/gpt-5.4-mini')
  const url = new URL(payload.base_url)
  expect(url.protocol).toBe('https:')
  expect(url.host).toBe('api.aimlapi.com')
})
