import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import MealsView from '../MealsView.vue'
import { apiService } from '../../services/api.js'

vi.mock('../../services/api.js', () => ({
  apiService: { getMeals: vi.fn(), updateMealStatus: vi.fn() },
}))

const chili = {
  meal_id: 'm1',
  meal_name: 'Turkey chili',
  description: 'With beans and corn',
  thumbnail_url: 'chili.jpg',
  date_shipped: '2026-12-19',
  status: 'available',
}

let wrapper
const show = async () => {
  wrapper = mount(MealsView)
  await flushPromises()
}

beforeEach(() => {
  apiService.getMeals.mockReset().mockResolvedValue([chili])
  apiService.updateMealStatus.mockReset()
})
afterEach(() => wrapper?.unmount())

describe('Meals', () => {
  it('says no meals have been delivered when there are none', async () => {
    apiService.getMeals.mockResolvedValue([])
    await show()
    expect(wrapper.get('.empty-state').text()).toContain('No meals have been delivered yet.')
  })

  it('only mentions the filter when a filter finds nothing', async () => {
    apiService.getMeals.mockResolvedValue([])
    await show()
    await wrapper.get('select').setValue('expired')
    await flushPromises()
    expect(wrapper.get('.empty-state').text()).toContain('No meals found with status "expired"')
    expect(wrapper.get('.empty-state').text()).not.toContain('delivered yet')
  })

  it('shows one refresh icon at a time', async () => {
    let finish
    apiService.getMeals.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    wrapper = mount(MealsView)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.refresh-btn').text()).toBe('⟳ Refresh')
    finish([chili])
    await flushPromises()
    expect(wrapper.get('.refresh-btn').text()).toBe('↻ Refresh')
  })

  it('marks a meal prepared', async () => {
    apiService.updateMealStatus.mockResolvedValue({ ...chili, status: 'prepared' })
    await show()
    await wrapper.get('.prepared-button').trigger('click')
    await flushPromises()
    expect(apiService.updateMealStatus).toHaveBeenCalledWith('m1', { status: 'prepared' })
    expect(wrapper.get('.prepared-button').text()).toContain('Mark Available')
  })
})
