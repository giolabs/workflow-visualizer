// The isometric flow: the session's work as an Isoflow diagram (web/flow.html), one band per
// architecture layer, the files each layer holds, and the agents standing on the layer they
// touched last, wired to the orchestrator. Pure: the hooks module builds it from the rack state
// and the page only draws it, so the layout is tested here and the browser needs no logic.
import type { RackAgent, RackState } from '../types'
import type { Strings } from './i18n'
import { usdOf } from './pricing'
import { base, clip } from './text'

export const LAYERS = ['ui', 'api', 'service', 'domain', 'data', 'infra', 'tests', 'docs', 'config', 'other'] as const
export type Layer = (typeof LAYERS)[number]

/** Where an agent with no file stands: the band of the orchestrator. */
export const ORCHESTRATION = 'orchestration'
export type Band = Layer | typeof ORCHESTRATION

export const FILES_PER_LAYER = 10
export const AGENTS_PER_BAND = 12
const BAND_H = 5
const STEP = 2

type Coords = { x: number; y: number }
type FlowIcon = { id: string; name: string; url: string; collection?: string; isIsometric?: boolean }
type FlowItem = { id: string; name: string; description?: string; icon?: string }
type FlowViewItem = { id: string; tile: Coords }
type FlowRectangle = { id: string; color?: string; from: Coords; to: Coords }
type FlowConnector = { id: string; color?: string; width?: number; style?: 'SOLID' | 'DOTTED' | 'DASHED'; anchors: { id: string; ref: { item?: string; tile?: Coords } }[] }
type FlowTextBox = { id: string; tile: Coords; content: string; fontSize?: number }

/** Isoflow's `InitialData`: what `<Isoflow initialData>` takes, as its schema spells it. */
export type FlowModel = {
  title: string
  version: string
  icons: FlowIcon[]
  colors: { id: string; value: string }[]
  items: FlowItem[]
  views: {
    id: string
    name: string
    items: FlowViewItem[]
    rectangles: FlowRectangle[]
    connectors: FlowConnector[]
    textBoxes: FlowTextBox[]
  }[]
  fitToView: boolean
}

export type FlowBandSummary = { band: Band; files: number; hidden: number; live: number; done: number; failed: number; usd: number }

export type Flow = {
  model: FlowModel
  bands: FlowBandSummary[]
  files: number
  agents: number
}

/** Rules in order: the first that matches wins, so a test under `src/api/` is a test. */
const RULES: [Layer, RegExp][] = [
  ['tests', /(^|\/)(tests?|__tests__|spec|e2e|cypress|playwright|__mocks__)\/|\.(test|spec|e2e)\.[a-z]+$|_test\.(go|py|dart|rs)$/],
  ['docs', /(^|\/)(docs?|adr|decisions|openspec|\.planning|scrum|rfcs?|wiki)\/|\.(md|mdx|rst|adoc|txt)$|(^|\/)(readme|changelog|license|contributing)(\.|$)/],
  ['infra', /(^|\/)(\.github|infra|terraform|k8s|kubernetes|helm|deploy|deployment|ansible|docker|\.circleci|\.gitlab)\/|(^|\/)(dockerfile|docker-compose[^/]*\.ya?ml|makefile|procfile)$|\.(tf|tfvars|hcl)$/],
  ['config', /(^|\/)(config|configs|\.vscode|\.claude|settings)\/|(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|tsconfig[^/]*\.json|pubspec\.ya?ml|pyproject\.toml|setup\.cfg|cargo\.toml|go\.mod|go\.sum|gemfile|composer\.json|\.env[^/]*|\.eslintrc[^/]*|\.prettierrc[^/]*|babel\.config\.[a-z]+|vite\.config\.[a-z]+|next\.config\.[a-z]+|jest\.config\.[a-z]+|\.editorconfig|\.gitignore)$|\.(toml|ini|properties)$/],
  ['data', /(^|\/)(repositor(y|ies)|prisma|migrations?|db|database|dal|seeds?|schema|persistence|dao|orm|models\/sql)\/|\.(repository|repo|dao|migration|entity\.sql)\.[a-z]+$|\.(sql|prisma)$/],
  ['api', /(^|\/)(controllers?|routes?|routers?|api|handlers?|endpoints?|resolvers?|graphql|rest|http|gateway|middlewares?|guards?|interceptors?)\/|\.(controller|route|routes|router|handler|resolver|middleware|guard|interceptor)\.[a-z]+$/],
  ['service', /(^|\/)(services?|use-?cases?|application|app\/services|jobs?|workers?|tasks?|commands?|queries|processors?|orchestrat(or|ion)|pipelines?)\/|\.(service|usecase|use-case|job|worker|command|query|processor)\.[a-z]+$/],
  ['domain', /(^|\/)(domain|entities|models?|dtos?|types|schemas|interfaces|contracts|value-?objects?|aggregates?|events?|enums?)\/|\.(entity|model|dto|type|types|schema|interface|enum|event)\.[a-z]+$|\.d\.ts$|\.proto$/],
  ['ui', /(^|\/)(components?|pages?|views?|screens?|widgets?|layouts?|ui|frontend|web|client|public|assets|styles?|theme|presentation|templates?|hooks|stores?|state|features?)\/|\.(tsx|jsx|vue|svelte|css|scss|sass|less|html|xaml|storyboard)$|lib\/.*\.dart$|\.(component|page|view|screen|widget|hook|store|slice)\.[a-z]+$/],
]

/** The architecture layer a path belongs to, by its folders and suffix; `other` when none says. */
export function layerOf(path: string): Layer {
  const p = path.toLowerCase().replace(/\\/g, '/')
  for (const [layer, re] of RULES) if (re.test(p)) return layer

  return 'other'
}

/** Isometric cube: top, left and right faces, as a data URL Isoflow draws as-is. */
function cube(top: string, left: string, right: string, tall = false): string {
  const t = tall ? 4 : 22
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<polygon points="50,${t} 86,${t + 18} 50,${t + 36} 14,${t + 18}" fill="${top}"/>` +
    `<polygon points="14,${t + 18} 50,${t + 36} 50,96 14,78" fill="${left}"/>` +
    `<polygon points="50,${t + 36} 86,${t + 18} 86,78 50,96" fill="${right}"/>` +
    `</svg>`

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const ICONS: FlowIcon[] = [
  { id: 'file', name: 'file', url: cube('#4a5570', '#2a3040', '#232838'), isIsometric: true },
  { id: 'more', name: 'more', url: cube('#3b4356', '#232838', '#1c2130'), isIsometric: true },
  { id: 'live', name: 'agent working', url: cube('#f0c35c', '#d29922', '#9a6f14'), isIsometric: true },
  { id: 'think', name: 'agent thinking', url: cube('#8ec5ff', '#58a6ff', '#2f6fb8'), isIsometric: true },
  { id: 'done', name: 'agent done', url: cube('#6fd38a', '#3fb950', '#2a8a3a'), isIsometric: true },
  { id: 'failed', name: 'agent failed', url: cube('#ff8a80', '#f85149', '#b3362f'), isIsometric: true },
  { id: 'boot', name: 'agent booting', url: cube('#9aa3b5', '#6e7681', '#4b515b'), isIsometric: true },
  { id: 'idle', name: 'idle', url: cube('#9aa3b5', '#6e7681', '#4b515b'), isIsometric: true },
  { id: 'main', name: 'orchestrator', url: cube('#f0a080', '#d97757', '#a0513a', true), isIsometric: true },
]

const COLORS: { id: string; value: string }[] = [
  { id: '__DEFAULT__', value: '#8a92a6' },
  { id: 'live', value: '#d29922' },
  { id: 'think', value: '#58a6ff' },
  { id: 'done', value: '#3fb950' },
  { id: 'failed', value: '#f85149' },
  { id: 'dim', value: '#4b515b' },
  { id: 'band-orchestration', value: '#2b2320' },
  { id: 'band-ui', value: '#1d2a3a' },
  { id: 'band-api', value: '#1f2d26' },
  { id: 'band-service', value: '#2c2a1e' },
  { id: 'band-domain', value: '#2a1f2e' },
  { id: 'band-data', value: '#1e2b2e' },
  { id: 'band-infra', value: '#2e2420' },
  { id: 'band-tests', value: '#26262e' },
  { id: 'band-docs', value: '#222a22' },
  { id: 'band-config', value: '#2a2a2a' },
  { id: 'band-other', value: '#22252c' },
]

function iconOf(a: RackAgent): string {
  if (a.status === 'done') return 'done'
  if (a.status === 'failed') return 'failed'
  if (a.status === 'spawning') return 'boot'
  if (a.status === 'idle') return 'idle'

  return a.phase === 'thinking' ? 'think' : 'live'
}

function colorOf(a: RackAgent): string {
  if (a.status === 'done') return 'done'
  if (a.status === 'failed') return 'failed'
  if (a.status === 'running') return a.phase === 'thinking' ? 'think' : 'live'

  return 'dim'
}

const isLive = (a: RackAgent): boolean => a.status === 'running' || a.status === 'spawning'

function fmtTok(n: number): string {
  if (n < 1_000) return String(n)
  if (n < 1_000_000) return `${(n / 1_000).toFixed(1)}k`

  return `${(n / 1_000_000).toFixed(2)}M`
}

function agentNote(a: RackAgent, t: Strings): string {
  const usd = usdOf(a)
  const tokens = a.input + a.output + a.cacheRead + a.cacheWrite
  const files = a.files.length > 0 ? ` · ${t.flowFiles}: ${a.files.slice(-6).map(base).join(', ')}` : ''

  return clip(`${a.doing} · ${a.model} · ${fmtTok(tokens)} tok${usd === null ? '' : ` ≈ $${usd.toFixed(usd < 1 ? 3 : 2)}`}${files}`, 1000)
}

/** A stable id for a path, safe for Isoflow and the page's DOM. */
const fileId = (path: string): string => `f-${path.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80)}`

/**
 * The diagram: bands in `LAYERS` order under an orchestration band, each band only when a file or
 * an agent lands in it. Files keep their first-seen order so a growing session adds to the right
 * instead of reshuffling; past `FILES_PER_LAYER` a `+N` cube stands for the rest.
 */
export function buildFlow(state: Pick<RackState, 'agents' | 'main'>, t: Strings): Flow {
  const agents = state.agents
  const seen: string[] = []
  for (const a of agents) for (const f of a.files) if (!seen.includes(f)) seen.push(f)
  const filesByLayer = new Map<Layer, string[]>()
  for (const f of seen) {
    const layer = layerOf(f)
    filesByLayer.set(layer, [...(filesByLayer.get(layer) ?? []), f])
  }
  const bandOf = (a: RackAgent): Band => {
    const last = a.files[a.files.length - 1]

    return last === undefined ? ORCHESTRATION : layerOf(last)
  }
  const agentsByBand = new Map<Band, RackAgent[]>()
  for (const a of agents) {
    const band = bandOf(a)
    agentsByBand.set(band, [...(agentsByBand.get(band) ?? []), a])
  }
  const bands: Band[] = [ORCHESTRATION, ...LAYERS.filter(l => (filesByLayer.get(l)?.length ?? 0) > 0 || (agentsByBand.get(l)?.length ?? 0) > 0)]

  const items: FlowItem[] = []
  const viewItems: FlowViewItem[] = []
  const rectangles: FlowRectangle[] = []
  const connectors: FlowConnector[] = []
  const textBoxes: FlowTextBox[] = []
  const summaries: FlowBandSummary[] = []
  const placedFile = new Set<string>()
  // As wide as the fullest band needs, so the diagram stays compact while the session is small.
  const widest = Math.max(
    1,
    ...bands.map(b => Math.min(FILES_PER_LAYER + 1, filesByLayer.get(b as Layer)?.length ?? 0)),
    ...bands.map(b => Math.min(AGENTS_PER_BAND + 1, (agentsByBand.get(b)?.length ?? 0) + (b === ORCHESTRATION ? 1 : 0))),
  )
  const width = Math.max(6, 3 + STEP * widest)

  const main = state.main
  bands.forEach((band, row) => {
    // Isoflow projects larger y towards the viewer: the orchestration band gets the largest y so it
    // reads at the top, the deepest layer at the bottom.
    const top = (bands.length - 1 - row) * BAND_H
    const label = band === ORCHESTRATION ? t.flowOrchestration : t.flowLayers[band]
    rectangles.push({ id: `band-${band}`, color: `band-${band}`, from: { x: 0, y: top }, to: { x: width - 1, y: top + BAND_H - 2 } })
    textBoxes.push({ id: `label-${band}`, tile: { x: 0, y: top }, content: clip(label, 100), fontSize: 0.7 })

    const files = band === ORCHESTRATION ? [] : (filesByLayer.get(band) ?? [])
    const shownFiles = files.slice(0, FILES_PER_LAYER)
    shownFiles.forEach((f, i) => {
      const id = fileId(f)
      if (placedFile.has(id)) return
      placedFile.add(id)
      const touchers = agents.filter(a => a.files.includes(f)).map(a => a.description)
      items.push({ id, name: clip(base(f), 100), description: clip(`${f}${touchers.length > 0 ? ` · ${touchers.join(', ')}` : ''}`, 1000), icon: 'file' })
      viewItems.push({ id, tile: { x: 2 + i * STEP, y: top + 1 } })
    })
    if (files.length > shownFiles.length) {
      const id = `more-${band}`
      items.push({ id, name: clip(t.flowMore(files.length - shownFiles.length), 100), description: clip(files.slice(shownFiles.length).join('\n'), 1000), icon: 'more' })
      viewItems.push({ id, tile: { x: 2 + shownFiles.length * STEP, y: top + 1 } })
    }

    let x = 1
    if (band === ORCHESTRATION && main) {
      items.push({ id: 'main', name: clip(main.description, 100), description: agentNote(main, t), icon: 'main' })
      viewItems.push({ id: 'main', tile: { x, y: top + 3 } })
      x += STEP
    }
    const bandAgents = agentsByBand.get(band) ?? []
    const shownAgents = bandAgents.slice(-AGENTS_PER_BAND)
    for (const a of shownAgents) {
      const id = `a-${a.id}`
      items.push({ id, name: clip(a.description, 100), description: agentNote(a, t), icon: iconOf(a) })
      viewItems.push({ id, tile: { x, y: top + 3 } })
      x += STEP
      if (main) connectors.push({ id: `c-main-${a.id}`, color: 'dim', width: 6, style: 'DASHED', anchors: [{ id: `c-main-${a.id}-0`, ref: { item: 'main' } }, { id: `c-main-${a.id}-1`, ref: { item: id } }] })
      const last = a.files[a.files.length - 1]
      if (last !== undefined) {
        const target = placedFile.has(fileId(last)) ? fileId(last) : `more-${band}`
        if (items.some(i => i.id === target)) {
          connectors.push({ id: `c-${a.id}-file`, color: colorOf(a), width: 10, style: isLive(a) ? 'SOLID' : 'DOTTED', anchors: [{ id: `c-${a.id}-file-0`, ref: { item: id } }, { id: `c-${a.id}-file-1`, ref: { item: target } }] })
        }
      }
    }
    if (bandAgents.length > shownAgents.length) {
      const id = `more-agents-${band}`
      items.push({ id, name: clip(t.flowMore(bandAgents.length - shownAgents.length), 100), icon: 'more' })
      viewItems.push({ id, tile: { x, y: top + 3 } })
    }
    summaries.push({
      band,
      files: files.length,
      hidden: files.length - shownFiles.length,
      live: bandAgents.filter(isLive).length,
      done: bandAgents.filter(a => a.status === 'done').length,
      failed: bandAgents.filter(a => a.status === 'failed').length,
      usd: bandAgents.reduce((n, a) => n + (usdOf(a) ?? 0), 0),
    })
  })

  const model: FlowModel = {
    title: clip(t.flowTitle, 100),
    version: '1',
    icons: ICONS,
    colors: COLORS,
    items,
    views: [{ id: 'flow', name: clip(t.flowTitle, 100), items: viewItems, rectangles, connectors, textBoxes }],
    fitToView: true,
  }

  return { model, bands: summaries, files: seen.length, agents: agents.length }
}
