import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useNow } from '../useNow.js'

let renders
const Host = {
  setup: () => ({ now: useNow() }),
  render() {
    renders++
    return `${this.now.getHours()}:${this.now.getMinutes()}`
  },
}

beforeEach(() => {
  renders = 0
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 21, 12, 6, 30))
})
afterEach(() => vi.useRealTimers())

describe('useNow', () => {
  it('updates when the minute changes, and not before', async () => {
    const wrapper = mount(Host)
    await vi.advanceTimersByTimeAsync(29000)
    expect(wrapper.text()).toBe('12:6')
    expect(renders).toBe(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toBe('12:7')
    expect(renders).toBe(2)
    wrapper.unmount()
  })

  it('shows the real time on the first tick after the tablet sleeps', async () => {
    const wrapper = mount(Host)
    vi.setSystemTime(new Date(2026, 11, 22, 7, 45, 10)) // timers did not run meanwhile
    await vi.advanceTimersByTimeAsync(1000)
    await nextTick()
    expect(wrapper.text()).toBe('7:45')
    wrapper.unmount()
  })

  it('clears the timer on unmount', () => {
    const wrapper = mount(Host)
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
