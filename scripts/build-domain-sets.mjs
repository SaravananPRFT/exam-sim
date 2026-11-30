import { load } from 'cheerio'
import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SETS_DIR = join(__dirname, '..', 'data', 'sets', 'ccar-f')

const DOMAINS = [
  {
    key: 'd1',
    setId: 'domain-1',
    slug: 'domain-1-agentic-architecture',
    title: 'Domain 1 – Agentic Architecture & Orchestration',
    canonical: 'Agentic Architecture & Orchestration',
  },
  {
    key: 'd2',
    setId: 'domain-2',
    slug: 'domain-2-tool-design-mcp',
    title: 'Domain 2 – Tool Design & MCP Integration',
    canonical: 'Tool Design & MCP Integration',
  },
  {
    key: 'd3',
    setId: 'domain-3',
    slug: 'domain-3-claude-code-workflows',
    title: 'Domain 3 – Claude Code Configuration & Workflows',
    canonical: 'Claude Code Configuration & Workflows',
  },
  {
    key: 'd4',
    setId: 'domain-4',
    slug: 'domain-4-prompt-engineering-structured-output',
    title: 'Domain 4 – Prompt Engineering & Structured Output',
    canonical: 'Prompt Engineering & Structured Output',
  },
  {
    key: 'd5',
    setId: 'domain-5',
    slug: 'domain-5-context-management-reliability',
    title: 'Domain 5 – Context Management & Reliability',
    canonical: 'Context Management & Reliability',
  },
]

// Map Set 6's scenario labels to canonical domains
const SCENARIO_MAP = {
  'scenario 1 - customer support resolution agent': 'd1',
  'scenario 2 - code generation with claude code':  'd3',
  'scenario 3 - multi-agent research system':       'd1',
  'scenario 4 - developer productivity tools':      'd2',
  'scenario 5 - claude code in ci/cd':              'd3',
  'scenario 6 - structured data extraction':        'd4',
}

function normalizeDomain(raw) {
  const t = raw.trim()
  for (const d of DOMAINS) {
    if (t === d.canonical) return d.key
    // Handle HTML entity &amp; or spacing differences
    const normalised = t.replace(/&amp;/g, '&').replace(/\s*&\s*/g, ' & ').trim()
    if (normalised === d.canonical) return d.key
    if (t.toLowerCase() === d.canonical.toLowerCase()) return d.key
  }
  // Prefix match on first word group (before ' & ')
  for (const d of DOMAINS) {
    const prefix = d.canonical.split(' & ')[0].toLowerCase()
    if (t.toLowerCase().startsWith(prefix)) return d.key
  }
  // Scenario label fallback (Set 6)
  const scenarioKey = SCENARIO_MAP[t.toLowerCase()]
  if (scenarioKey) return scenarioKey
  return null
}

// Keyword-based domain inference for questions with no "Domain X" tag at all
function inferDomainFromText(klText) {
  const t = klText.toLowerCase()
  // Claude Code specific signals (check before "tool" to avoid ambiguity)
  if (/claude\.md|slash command|pre.*tool.*use|post.*tool.*use|\.claude[/\\]|hooks? system|hooks? config|background.*task|subagent.*hook|codebase.*explor|claude code.*workflow|workflow.*claude code/.test(t)) return 'd3'
  // Agentic / multi-agent orchestration
  if (/multi.?agent|orchestrat|subagent|agent.*pipeline|agent.*loop|parallel.*sub.?task|handoff|spawn.*agent|coordinator.*agent|agent.*architect/.test(t)) return 'd1'
  // Tool Design & MCP
  if (/\bmcp\b|model context protocol|tool.*design|tool.*schema|function.*call|tool.*definition|mcp.*server|server.*tool/.test(t)) return 'd2'
  // Prompt Engineering & Structured Output
  if (/prompt.*engineer|structured.*output|json.*schema|data.*extraction|system.*prompt|chain.*of.*thought|few.?shot|output.*format|xml.*tag/.test(t)) return 'd4'
  // Context Management & Reliability
  if (/context.*window|token.*limit|context.*manag|long.*context|reliab|hallucin|groundedness|citation|summariz.*context/.test(t)) return 'd5'
  return null
}

const sourceFiles = readdirSync(SETS_DIR)
  .filter(f => /\.html$/i.test(f) && !/^domain-/i.test(f))
  .sort()

console.log(`Found ${sourceFiles.length} source files:`)
for (const f of sourceFiles) console.log(`  ${f}`)
console.log()

// buckets: domainKey → { cardHtml, filename, originalQnum }[]
const buckets = new Map(DOMAINS.map(d => [d.key, []]))
let totalQ = 0
let totalWarn = 0

for (const filename of sourceFiles) {
  const html = readFileSync(join(SETS_DIR, filename), 'utf-8')
  const $ = load(html)
  let count = 0

  $('.question-card[data-qnum]').each((_, el) => {
    const $c = $(el)
    const qnum = $c.attr('data-qnum') ?? '?'
    const klText = $c.find('.key-learning-text').text().trim()
    const dm = /Domain\s+(.+)$/.exec(klText)
    const domainKey = dm ? normalizeDomain(dm[1]) : null

    // Fall back to keyword inference when no standard "Domain X" tag is present
    const resolvedKey = domainKey ?? inferDomainFromText(klText)

    if (!resolvedKey) {
      const rawDomain = dm ? dm[1] : '(no Domain tag in key-learning-text)'
      console.warn(`  WARN: ${filename} q${qnum} — unresolvable domain: "${rawDomain}"`)
      totalWarn++
      return
    }

    // Log inference if we used the fallback
    if (!domainKey && resolvedKey) {
      const inferred = DOMAINS.find(d => d.key === resolvedKey)?.canonical ?? resolvedKey
      console.log(`  INFO: ${filename} q${qnum} — inferred domain "${inferred}" from keywords`)
    }

    buckets.get(resolvedKey).push({ cardHtml: $.html($c), filename, originalQnum: qnum })
    count++
    totalQ++
  })

  console.log(`  ✓ ${filename}: ${count} questions`)
}

console.log('\nDomain breakdown:')
for (const d of DOMAINS) {
  const count = buckets.get(d.key).length
  console.log(`  ${d.title}: ${count} questions`)
}
if (totalWarn > 0) {
  console.log(`\n⚠  ${totalWarn} question(s) had unrecognized/missing domains and were skipped.`)
}

// Generate one HTML file per domain
console.log('\nGenerating domain HTML files...')

for (const domain of DOMAINS) {
  const cards = buckets.get(domain.key)

  const renumbered = cards.map(({ cardHtml, filename, originalQnum }, i) => {
    const n = i + 1
    const $ = load(cardHtml)
    const $c = $('.question-card')

    $c.attr('id', `q${n}`)
    $c.attr('data-qnum', String(n))
    // Traceability — not read by app parser, useful for debugging
    $c.attr('data-source-set', filename)
    $c.attr('data-original-id', `${filename.replace(/\.html$/i, '')}-q${originalQnum}`)
    // Update internal element IDs that reference the old question number
    $c.find('.q-status-dot').attr('id', `dot-${n}`)
    $c.find('.q-badge').attr('id', `badge-${n}`)
    $c.find('[id]').filter((_, el) => {
      const id = $(el).attr('id') ?? ''
      return /^choices-/.test(id)
    }).attr('id', `choices-${n}`)
    $c.find('[id]').filter((_, el) => {
      const id = $(el).attr('id') ?? ''
      return /^expls-/.test(id)
    }).attr('id', `expls-${n}`)
    $c.find('.q-title').text(`Question ${n}`)

    return $.html($c)
  })

  const outputHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="set-id" content="${domain.setId}">
  <meta name="set-title" content="${domain.title}">
  <title>${domain.title}</title>
</head>
<body>
  <div class="page-body">
    ${renumbered.join('\n    ')}
  </div>
</body>
</html>
`

  const outPath = join(SETS_DIR, `${domain.slug}.html`)
  writeFileSync(outPath, outputHtml, 'utf-8')
  console.log(`  ✓ ${domain.slug}.html — ${cards.length} questions`)
}

console.log(`\nDone! ${totalQ} questions distributed across ${DOMAINS.length} domain files.`)
if (totalWarn > 0) {
  process.exitCode = 1
}
