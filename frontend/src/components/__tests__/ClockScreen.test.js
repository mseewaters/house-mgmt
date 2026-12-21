import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ClockScreen from '../ClockScreen.vue'
import { sampleClockProps } from '../clockSampleData.js'

const mountClock = (overrides = {}) =>
  mount(ClockScreen, { props: { ...sampleClockProps, ...overrides } })

const withCounts = (...counts) =>
  sampleClockProps.members.map((m, i) => ({ ...m, overdueCount: counts[i] }))

afterEach(() => vi.restoreAllMocks())

describe('ClockScreen', () => {
  it.each([
    ['nobody overdue', [0, 0, 0, 0, 0]],
    ['some overdue', [2, 0, 1, 0, 0]],
    ['everyone overdue', [1, 2, 3, 4, 5]],
  ])('renders all five members in fixed order with %s', (_, counts) => {
    const wrapper = mountClock({ members: withCounts(...counts) })
    expect(wrapper.findAll('.member .name').map((n) => n.text())).toEqual([
      'Bob', 'Marjorie', 'Layla', 'Lucy', 'Sadie',
    ])
  })

  it('shows a badge only when overdueCount is above zero', () => {
    const members = mountClock({ members: withCounts(0, 1, 9, 10, 25) }).findAll('.member')
    expect(members[0].find('.badge').exists()).toBe(false)
    expect(members[0].classes()).not.toContain('overdue')
    expect(members[1].classes()).toContain('overdue')
    // firstChild is the visible number; the rest is screen reader text
    const shown = members.slice(1).map((m) => m.find('.badge').element.firstChild.textContent)
    expect(shown).toEqual(['1', '9', '9+', '9+'])
  })

  it('shows placeholders and no errors when weather is null', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = mountClock({ weather: null })
    expect(wrapper.find('.temp').text()).toBe('--')
    expect(wrapper.find('.condition').text()).toBe('No weather')
    expect(wrapper.findAll('.stats dd').map((d) => d.text())).toEqual(['--', '--', '--', '--'])
    expect(wrapper.find('.weather-icon').exists()).toBe(false)
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })
})
