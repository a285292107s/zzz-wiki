// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi
    .fn()
    .mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
})

const { detailMock, listMock } = vi.hoisted(() => ({
  detailMock: vi.fn(),
  listMock: vi.fn(),
}))
vi.mock('@/data/api', () => ({ api: { detail: detailMock, list: listMock } }))

import AgentDetailView from '../src/views/AgentDetailView.vue'

const detail = {
  id: 1091,
  name: '星见雅',
  code_name: 'MIYABI',
  rarity: 4,
  element_type: { 202: 'Ice' },
  weapon_type: { 1: 'Attack' },
  hit_type: { 101: 'Slash' },
  camp: { 6: '对空洞特别行动部第六课' },
  partner_info: {
    full_name: '星见雅',
    gender: '女',
    birthday: '6/28',
    stature: '172',
  },
}

const weapons = [{ Id: 14109, icon: 'Weapon_S_1091', zh: '霰落星殿' }]

async function mountDetail() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/agents', component: {} },
      { path: '/agents/:id', component: {} },
      { path: '/w-engines', component: {} },
      { path: '/w-engines/:id', component: {} },
    ],
  })
  await router.push('/agents/1091')
  const w = mount(AgentDetailView, { global: { plugins: [router] } })
  await flushPromises()
  return w
}

function dossierCell(w: Awaited<ReturnType<typeof mountDetail>>, label: string) {
  return w.findAll('#dossier .d-item').find((c) => c.find('dt').text() === label)
}

beforeEach(() => {
  detailMock.mockReset()
  listMock.mockReset()
  detailMock.mockResolvedValue(detail)
  listMock.mockResolvedValue(weapons)
})

describe('AgentDetailView 档案详情承接封面细节', () => {
  it('封面不再出现攻击类型（情报归档案详情）', async () => {
    const w = await mountDetail()
    expect(w.find('.ahead').text()).not.toContain('斩击')
  })

  it('攻击类型成为档案字段', async () => {
    const w = await mountDetail()
    const cell = dossierCell(w, '攻击类型')
    expect(cell).toBeTruthy()
    expect(cell?.find('dd').text()).toBe('斩击')
  })
})

describe('AgentDetailView 查阅与分享', () => {
  it('影画保留按键，收起剧情不隐藏效果，编号可以直接定位', async () => {
    detailMock.mockResolvedValue({
      ...detail,
      talent: { 6: { name: '蓄能', desc: '长按<IconMap:Icon_Normal>进行蓄能', desc2: '剧情札记' } },
    })
    const w = await mountDetail()
    expect(w.get('#talent-6 .rich-key').attributes('src')).toContain('Icon_Normal')
    expect(w.get('#talent-6 .note').text()).toBe('剧情札记')
    await w.get('#talents button').trigger('click')
    expect(w.find('#talent-6 .note').exists()).toBe(false)
    expect(w.get('#talent-6 .desc').text()).toContain('进行蓄能')
    expect(w.get('#talents nav a').attributes('href')).toContain('#talent-6')
    w.unmount()
  })

  it('统一切换潜能、局部对比和取消单独设置不丢失基础招式', async () => {
    const block = { description: [
      { name: '招式', desc: '普通版本', potential: [0] },
      { name: '招式', desc: '强化版本', potential: [119100] },
    ] }
    detailMock.mockResolvedValue({
      ...detail,
      skill: { basic: block, special: block },
      potential_detail: { 119100: { level: 1, desc: '强化', level_show_name: '测试 I' } },
    })
    const w = await mountDetail()
    await w.get('#skills [role="group"] button').trigger('click')
    expect(w.get('#skill-basic').text()).toContain('普通版本')
    await w.get('#skill-basic .pot-switch').trigger('click')
    expect(w.get('#skill-basic').text()).toContain('强化版本')
    expect(w.get('#skill-special').text()).toContain('普通版本')
    expect(w.get('#skill-basic .local-flag').text()).toBe('单独设置')
    await w.get('#skills [role="group"] button:last-child').trigger('click')
    expect(w.find('.local-flag').exists()).toBe(false)
    expect(w.get('#skill-basic').text()).toContain('普通版本')
    w.unmount()
  })

  it('同页等级变更双向同步，统一调级保留角色等级、其他参数和技能锚点', async () => {
    const block = { description: [{ name: '招式', param: [{ name: '伤害', desc: '100%' }] }] }
    detailMock.mockResolvedValue({ ...detail, skill: { basic: block, special: block, chain: block } })
    const w = await mountDetail()
    const router = w.vm.$router
    await router.push('/agents/1091?lv=25&clv=4&source=test#skill-chain')
    await flushPromises()
    expect(w.get<HTMLInputElement>('#skill-chain input').element.value).toBe('4')
    expect(w.get<HTMLSelectElement>('#skills select').element.value).toBe('')
    await w.get('#skills select').setValue('8')
    await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ lv: '25', clv: '8', blv: '8', slv: '8', source: 'test' })
    expect(router.currentRoute.value.hash).toBe('#skill-chain')
    await w.get('.sn-item[href*="#stats"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.hash).toBe('#stats')
    expect(router.currentRoute.value.query.clv).toBe('8')
    await w.get('#skills select').setValue('12')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ lv: '25', source: 'test' })
    w.unmount()
  })
})
