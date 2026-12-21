import { describe, it, expect } from 'vitest'
import router from '../index.ts'
import ClockPage from '../../components/ClockPage.vue'

describe('router', () => {
  it('has only the home screen and the clock', () => {
    expect(router.getRoutes().map((r) => r.path).sort()).toEqual(['/', '/clock'])
  })

  it('shows the new clock at /clock', async () => {
    const { default: component } = await router.resolve('/clock').matched[0].components.default()
    expect(component).toBe(ClockPage)
  })
})
