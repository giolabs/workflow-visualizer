// The flow page's script, served by server.mjs as /flow.js: the page runs under a CSP that
// allows no inline script, so nothing here may move back into flow.html.
  const $ = id => document.getElementById(id)
  // Isoflow answers an invalid model with window.alert, which would block the page: log it instead.
  window.alert = message => { console.error('isoflow:', message); const n = $('note'); n.textContent = String(message); n.style.display = 'flex' }
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
  const tok = n => n < 1e3 ? String(n) : n < 1e6 ? (n/1e3).toFixed(1)+'k' : (n/1e6).toFixed(2)+'M'
  const usd = n => n === null || n === undefined ? '$?' : n < 0.01 ? '$'+n.toFixed(4) : n < 1 ? '$'+n.toFixed(3) : '$'+n.toFixed(2)
  const BAND_COLORS = { orchestration:'#d97757', ui:'#58a6ff', api:'#3fb950', service:'#d29922', domain:'#c678dd', data:'#56b6c2', infra:'#e06c75', tests:'#8a92a6', docs:'#98c379', config:'#abb2bf', other:'#6e7681' }

  let data = null
  let lastModelJson = ''
  let fitNext = true
  let lib = null
  let root = null

  async function loadLib() {
    try {
      const [React, ReactDOMClient, Iso] = await Promise.all([import('react'), import('react-dom/client'), import('isoflow')])
      lib = { React, createRoot: ReactDOMClient.createRoot, Isoflow: Iso.default }
      $('note').style.display = 'none'
      return true
    } catch (err) {
      $('note').textContent = (data && data.labels && data.labels.flowOffline) || 'The diagram library could not load.'
      $('note').style.display = 'flex'
      console.error(err)
      return false
    }
  }

  function drawDiagram() {
    if (!lib || !data || !data.flow) return
    const json = JSON.stringify(data.flow.model)
    if (json === lastModelJson) return
    lastModelJson = json
    const model = { ...data.flow.model, fitToView: fitNext }
    fitNext = false
    if (!root) root = lib.createRoot($('stage'))
    // A new initialData object reloads the model (Isoflow's own effect); the key forces a clean
    // scene so stale connectors never linger between pushes.
    root.render(lib.React.createElement(lib.Isoflow, {
      key: json.length + ':' + model.items.length,
      initialData: model,
      editorMode: 'EXPLORABLE_READONLY',
      mainMenuOptions: ['EXPORT.PNG', 'EXPORT.JSON'],
      renderer: { showGrid: false, backgroundColor: '#0f1117' },
      width: '100%',
      height: '100%',
    }))
  }

  function drawSide() {
    if (!data || !data.props) return
    const L = data.labels || {}, p = data.props, s = p.session, f = data.flow
    document.title = L.flowTitle || document.title
    $('h-title').firstChild.textContent = (L.flowTitle || 'Workflow Visualizer · flow').toUpperCase() + ' '
    $('back').textContent = '◀ ' + (L.flowBack || 'rack')
    $('fit').textContent = L.flowFit || 'fit'
    $('a-title').textContent = L.flowLegend ? (L.flowLayersTitle || 'layers') : 'layers'
    $('h-rack').textContent = f ? `· ${f.files} ${L.flowFiles || 'files'} · ${f.agents} ${L.agents || 'agents'}` : ''
    $('h-sum').innerHTML = (s.live > 0 ? `<span>●</span> ${s.live} ${esc(L.online || 'online')} · ` : '') + `${esc(L.sumAgents || 'Σ agents')} <b>${tok(s.agentsTokens)}</b> tok ≈ <b style="color:var(--ok)">${usd(s.agentsUsd)}</b>`
    if (!f || f.files === 0 && f.agents === 0) {
      $('bands').innerHTML = `<div class="band"><span class="dim">${esc(L.flowEmpty || 'No files touched yet.')}</span></div>`
    } else {
      $('bands').innerHTML = f.bands.map(b => {
        const name = b.band === 'orchestration' ? (L.flowOrchestration || 'Orchestration') : ((L.flowLayers || {})[b.band] || b.band)
        const agents = [b.live ? `<span style="color:var(--warn)">${b.live}●</span>` : '', b.done ? `<span style="color:var(--ok)">${b.done}✔</span>` : '', b.failed ? `<span style="color:var(--err)">${b.failed}✖</span>` : ''].filter(Boolean).join(' ')
        return `<div class="band"><span><span class="sw" style="background:${BAND_COLORS[b.band] || '#6e7681'}"></span>${esc(name)}</span><span class="n">${b.files ? `${b.files} ${esc(L.flowFiles || 'files')}${b.hidden ? ` (+${b.hidden})` : ''} · ` : ''}${agents || '—'}${b.usd ? ` · ${usd(b.usd)}` : ''}</span></div>`
      }).join('')
    }
    $('legend').textContent = L.flowLegend || ''
  }

  function render() { drawSide(); drawDiagram() }

  function connect() {
    const es = new EventSource('/events')
    es.onopen = () => { $('conn').textContent = 'live'; $('conn').className = 'conn' }
    es.onmessage = ev => { try { const next = JSON.parse(ev.data); if (next && next.props) { data = next; render() } } catch {} }
    es.onerror = () => { $('conn').textContent = 'reconnecting…'; $('conn').className = 'conn off'; es.close(); setTimeout(connect, 2000) }
  }

  $('fit').onclick = () => { fitNext = true; lastModelJson = ''; drawDiagram() }
  const ready = loadLib()
  fetch('/state').then(r => r.json()).then(async s => { if (s && s.props) data = s; await ready; render() }).catch(async () => { await ready; render() })
  connect()
