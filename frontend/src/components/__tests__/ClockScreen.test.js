import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ClockScreen from '../ClockScreen.vue'
import { sampleClockProps } from './clockSampleData.js'
import { seasons } from '../../services/seasons.js'

const christmas = seasons.find((s) => s.id === 'christmas')
const newYear = seasons.find((s) => s.id === 'newyear')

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

  describe('seasons', () => {
    const seasonal = (overrides = {}) =>
      mountClock({ season: christmas, countdown: '4 sleeps until Christmas', ...overrides })

    it('has no decorations without a season', () => {
      const wrapper = mountClock()
      expect(wrapper.find('.clock').classes()).not.toContain('seasonal')
      expect(wrapper.findAll('img')).toHaveLength(0)
      expect(wrapper.find('.countdown').exists()).toBe(false)
    })

    it('puts a hat on every face and keeps the overdue badges', () => {
      const wrapper = seasonal()
      expect(wrapper.findAll('.avatar .season-hat')).toHaveLength(5)
      expect(wrapper.findAll('.badge')).toHaveLength(3)
    })

    it('uses the glowing garland at night', () => {
      expect(seasonal().find('.season-border').attributes('src')).toBe(christmas.art.border.day)
      expect(seasonal({ theme: 'night' }).find('.season-border').attributes('src')).toBe(christmas.art.border.night)
    })

    it('decorates the weather panel', () => {
      const wrapper = seasonal()
      expect(wrapper.find('.weather .season-snow').exists()).toBe(true)
      expect(wrapper.find('.weather .season-corner').exists()).toBe(true)
    })

    it('marks every decoration as decorative', () => {
      for (const img of seasonal().findAll('img')) expect(img.attributes('alt')).toBe('')
    })

    it('shows the countdown under the date', () => {
      const when = seasonal().find('.when')
      expect(when.find('.countdown').text()).toBe('4 sleeps until Christmas')
    })

    it('hides the countdown while a notice is showing', () => {
      const wrapper = seasonal({ notice: "Can't update tasks" })
      expect(wrapper.find('.countdown').exists()).toBe(false)
      expect(wrapper.find('.notice').text()).toBe("Can't update tasks")
    })

    it('places the hat and corner art the way the season says', () => {
      const style = seasonal({ season: newYear }).find('.clock').attributes('style')
      expect(style).toContain('--hat-top: -36')
      expect(style).toContain('--hat-left: 28')
      expect(style).toContain('--hat-width: 64')
      expect(style).toContain('--hat-rotate: -10deg')
      expect(style).toContain('--corner-top: 10')
      expect(style).toContain('--corner-right: 14')
      expect(style).toContain('--corner-width: 132')
    })

    it('sets off fireworks in the weather panel at New Year only', () => {
      expect(seasonal({ season: newYear }).find('.weather .season-sky').attributes('src')).toBe(newYear.art.sky)
      expect(seasonal().find('.season-sky').exists()).toBe(false)
    })

    it('turns the panel midnight navy for New Year by day', () => {
      expect(seasonal({ season: newYear }).find('.clock').attributes('style')).toContain('--panel: #24324a')
    })

    it('turns the panel pine green by day and keeps walnut at night', () => {
      const style = (theme) => seasonal({ theme }).find('.clock').attributes('style') ?? ''
      expect(style('day')).toContain('--panel: #3a5a47')
      expect(style('day')).toContain('--season-accent: #a12236')
      expect(style('night')).not.toContain('--panel')
      expect(style('night')).toContain('--season-accent: #e2be6a')
    })
  })
})
