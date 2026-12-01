import { expect, test } from 'claude-code/testing'

import type { RackAgent } from '../types'
import { AGENTS_PER_BAND, FILES_PER_LAYER, LAYERS, buildFlow, layerOf } from '../hooks/flow'
import { strings } from '../hooks/i18n'

const NOW = 1_700_000_000_000

const agent = (id: string, files: string[], status: RackAgent['status'] = 'running', phase: RackAgent['phase'] = 'tool'): RackAgent => ({
  id,
  runKey: 'wf-1',
  index: 1,
  description: `worker ${id}`,
  task: 'do the thing',
  type: 'general-purpose',
  model: 'claude-sonnet-5-5',
  status,
  phase,
  startedAt: NOW,
  input: 1_000,
  output: 200,
  cacheRead: 5_000,
  cacheWrite: 0,
  steps: 3,
  tools: files.length,
  turns: 0,
  doing: 'Reading a file',
  log: [],
  history: [],
  files,
})

const main = { ...agent('main', []), description: 'Orchestrator', status: 'running' as const }

test('layerOf maps paths to architecture layers, tests and docs first', () => {
  expect(layerOf('src/api/users.controller.ts')).toBe('api')
  expect(layerOf('src/api/users.controller.test.ts')).toBe('tests')
  expect(layerOf('docs/adr/ADR-006-cache.md')).toBe('docs')
  expect(layerOf('openspec/changes/add-login/proposal.md')).toBe('docs')
  expect(layerOf('src/services/billing.service.ts')).toBe('service')
  expect(layerOf('prisma/migrations/0001_init/migration.sql')).toBe('data')
  expect(layerOf('src/domain/entities/invoice.entity.ts')).toBe('domain')
  expect(layerOf('app/components/Button.tsx')).toBe('ui')
  expect(layerOf('lib/screens/home_screen.dart')).toBe('ui')
  expect(layerOf('.github/workflows/ci.yml')).toBe('infra')
  expect(layerOf('Dockerfile')).toBe('infra')
  expect(layerOf('package.json')).toBe('config')
  expect(layerOf('C:\\repo\\src\\controllers\\a.ts')).toBe('api')
  expect(layerOf('mystery.bin')).toBe('other')
  for (const layer of LAYERS) expect(typeof layer).toBe('string')
})

test('buildFlow lays bands, files and agents out as a valid Isoflow model', () => {
  const t = strings('en')
  const flow = buildFlow(
    {
      main,
      agents: [
        agent('a1', ['src/api/users.controller.ts', 'src/services/users.service.ts']),
        agent('a2', ['app/components/Button.tsx'], 'done', 'off'),
        agent('a3', [], 'spawning', 'boot'),
      ],
    },
    t,
  )
  const view = flow.model.views[0]!
  const ids = new Set(flow.model.items.map(i => i.id))
  expect(ids.size).toBe(flow.model.items.length)
  for (const v of view.items) expect(ids.has(v.id)).toBe(true)
  for (const c of view.connectors) for (const a of c.anchors) expect(a.ref.item !== undefined && ids.has(a.ref.item)).toBe(true)
  const colorIds = new Set(flow.model.colors.map(c => c.id))
  for (const r of view.rectangles) expect(colorIds.has(r.color ?? '')).toBe(true)
  for (const c of view.connectors) expect(colorIds.has(c.color ?? '')).toBe(true)
  const iconIds = new Set(flow.model.icons.map(i => i.id))
  for (const i of flow.model.items) expect(iconIds.has(i.icon ?? '')).toBe(true)
  // Bands: orchestration first, then only the layers with something in them, in LAYERS order.
  expect(flow.bands.map(b => b.band)).toEqual(['orchestration', 'ui', 'api', 'service'])
  // a1 stands on its last file's layer (service), wired to that file and to the orchestrator.
  expect(view.connectors.some(c => c.id === 'c-a1-file' && c.style === 'SOLID')).toBe(true)
  expect(view.connectors.some(c => c.id === 'c-main-a1')).toBe(true)
  expect(view.connectors.some(c => c.id === 'c-a2-file' && c.style === 'DOTTED' && c.color === 'done')).toBe(true)
  expect(flow.bands.find(b => b.band === 'orchestration')?.live).toBe(1)
  expect(flow.files).toBe(3)
  expect(flow.agents).toBe(3)
  // Every name and description is within Isoflow's limits.
  for (const i of flow.model.items) {
    expect(i.name.length <= 100).toBe(true)
    expect((i.description ?? '').length <= 1000).toBe(true)
  }
})

test('buildFlow caps files per layer and agents per band with a +N cube', () => {
  const t = strings('es')
  const files = Array.from({ length: FILES_PER_LAYER + 5 }, (_, i) => `src/services/s${i}.service.ts`)
  const agents = Array.from({ length: AGENTS_PER_BAND + 3 }, (_, i) => agent(`w${i}`, [files[i % files.length]!]))
  const flow = buildFlow({ main, agents }, t)
  const view = flow.model.views[0]!
  expect(view.items.filter(v => v.id.startsWith('f-')).length).toBe(FILES_PER_LAYER)
  expect(flow.model.items.find(i => i.id === 'more-service')?.name).toBe('+5 más')
  expect(flow.model.items.find(i => i.id === 'more-agents-service')?.name).toBe('+3 más')
  expect(flow.bands.find(b => b.band === 'service')?.hidden).toBe(5)
  // An agent whose last file is hidden is wired to the +N cube instead.
  for (const c of view.connectors.filter(c => c.id.endsWith('-file'))) expect(c.anchors[1]!.ref.item === 'more-service' || c.anchors[1]!.ref.item!.startsWith('f-')).toBe(true)
})

test('buildFlow with nothing yet still yields a model Isoflow accepts', () => {
  const flow = buildFlow({ agents: [] }, strings('en'))
  expect(flow.model.views.length).toBe(1)
  expect(flow.model.items.length).toBe(0)
  expect(flow.bands.map(b => b.band)).toEqual(['orchestration'])
  expect(flow.model.colors.some(c => c.id === '__DEFAULT__')).toBe(true)
})
