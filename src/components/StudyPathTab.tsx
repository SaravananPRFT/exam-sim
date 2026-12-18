'use client'
import { useState, useEffect, useRef } from 'react'
import type { AttemptRecord, ExamMode, QuestionSet } from '@/types/exam'
import { useChecklist } from '@/lib/useStudyData'

// SetWithHistory mirrors the type in page.tsx (not exported, so redeclared here)
interface SetWithHistory extends QuestionSet {
  bestAttempt?: AttemptRecord
  attemptCount: number
}

// ── 39 Objectives ─────────────────────────────────────────────────────────────
const CCAR_P_OBJECTIVES = [
  {
    domain: 'Solution Design & Architecture',
    weight: 18,
    objectives: [
      { id: 'd1-o1', text: 'Split a business process into Claude, human, and collaborative steps, and justify each by reversibility, stakes, and accountability.' },
      { id: 'd1-o2', text: 'Find the component of an end-to-end architecture that fails first under a stated load or trust condition, including a missing feedback loop.' },
      { id: 'd1-o3', text: 'Choose between workflow, agent, augmented LLM, Skills, and hybrid designs, and explain the delegation boundary each creates.' },
      { id: 'd1-o4', text: 'Spot overlapping scopes, missing output schemas, parallelized dependencies, missing traces, and context over-sharing in orchestrator/subagent designs.' },
      { id: 'd1-o5', text: 'Do the value arithmetic and choose the option with the largest measurable outcome within an SLA or cost ceiling.' },
      { id: 'd1-o6', text: 'Choose a deployment surface and agent runtime from residency, compliance, procurement, feature, and operational-ownership constraints, and name the trade-off.' },
    ],
  },
  {
    domain: 'Claude Models, Prompting & Context Engineering',
    weight: 13,
    objectives: [
      { id: 'd2-o1', text: 'Choose the cheapest model tier that meets every binding constraint, and say why each alternative fails.' },
      { id: 'd2-o2', text: 'Diagnose underspecified, over-constrained, or contradictory system prompts, and choose a balanced revision.' },
      { id: 'd2-o3', text: 'Match technique to failure: structured output, few-shot, targeted examples, native thinking, or no change.' },
      { id: 'd2-o4', text: 'Find the largest token block in a context and reduce it without losing needed information.' },
      { id: 'd2-o5', text: 'Order prompts for caching (stable first, dynamic last), place breakpoints, and package shared content for reuse.' },
      { id: 'd2-o6', text: 'Choose context editing, memory, or compaction for long-running agents, and allocate reasoning effort by step.' },
    ],
  },
  {
    domain: 'Integration',
    weight: 21,
    objectives: [
      { id: 'd3-o1', text: 'Remove, scope down, or replace tools to meet least privilege and minimal footprint.' },
      { id: 'd3-o2', text: 'Find credential exposure and privilege escalation (shared admin keys, service accounts, model-controlled tenant IDs) and give the fix for each.' },
      { id: 'd3-o3', text: 'Identify whether accuracy or latency is binding, and choose the change that fixes it at least cost to the other.' },
      { id: 'd3-o4', text: 'Say which monitoring would have caught a silent failure (quality canaries, provenance, step traces, budgets, drift).' },
      { id: 'd3-o5', text: 'Choose full-context, indexed RAG (hybrid, contextual, reranked), or agentic search, with a low-relevance fallback.' },
      { id: 'd3-o6', text: 'Choose MCP, a direct API or CLI call, or an agent-to-agent handoff from latency, security, and statefulness constraints.' },
      { id: 'd3-o7', text: 'Decide between progressive discovery and loading everything up front, based on tool counts and task needs.' },
      { id: 'd3-o8', text: 'Map failure traces to backoff with jitter, circuit breakers, idempotency keys, version checks, fallback routing, and error classification.' },
    ],
  },
  {
    domain: 'Evaluation, Testing & Optimization',
    weight: 17,
    objectives: [
      { id: 'd4-o1', text: 'Name the missing evaluation dimension behind a production failure (groundedness, security, cost, content coverage, distribution).' },
      { id: 'd4-o2', text: 'Derive a success criterion from a business outcome and choose a test mix that covers the deployed distribution.' },
      { id: 'd4-o3', text: 'Recognize position, verbosity, self-preference, and drift bias in an LLM judge, and apply the matching fix.' },
      { id: 'd4-o4', text: 'Design a paired, multi-trial comparison within a budget, and judge whether a difference exceeds variance.' },
      { id: 'd4-o5', text: 'Isolate a root cause from traces: prompt, retrieval, hallucination, tool error, or model mismatch.' },
      { id: 'd4-o6', text: 'Read cost and latency telemetry (cache hits, output share, tail latency) and choose the optimization that keeps the quality floor.' },
      { id: 'd4-o7', text: 'Choose pin, re-tune, re-baseline, or defer for a model migration, given a deadline and regression results.' },
    ],
  },
  {
    domain: 'Governance, Safety & Risk Management',
    weight: 16,
    objectives: [
      { id: 'd5-o1', text: 'Place a guardrail where the harmful action happens, without blocking the legitimate use.' },
      { id: 'd5-o2', text: 'Map injection surfaces (documents, tool results, MCP, web, email, Skills) to controls such as privilege separation, gating, and allowlists.' },
      { id: 'd5-o3', text: 'Rank deployment risks by exposure, including quota exhaustion and supply-chain risk.' },
      { id: 'd5-o4', text: 'Place human approval gates only at irreversible or high-stakes steps, with aggregate limits and effective review screens.' },
      { id: 'd5-o5', text: 'Map compliance obligations to controls: residency, retention, BAA, redaction, tenant isolation, audit logs.' },
      { id: 'd5-o6', text: 'Tell data bias, prompt-framing bias, and evaluation-design bias apart, and choose the matching mitigation.' },
    ],
  },
  {
    domain: 'Stakeholder Communication & Lifecycle Management',
    weight: 7,
    objectives: [
      { id: 'd6-o1', text: 'Spot unsupportable commitments in SLAs and discovery notes, and rewrite them as measurable or architectural fixes.' },
      { id: 'd6-o2', text: 'Revise an ADR so it addresses every stakeholder constraint, states trade-offs and residual risk, and does not overstate certainty.' },
      { id: 'd6-o3', text: 'Find what is missing from a handoff package: runbook, dependency inventory, lifecycle plan, or quality monitoring.' },
    ],
  },
  {
    domain: 'Developer Productivity & Operational Enablement',
    weight: 8,
    objectives: [
      { id: 'd7-o1', text: 'Package a workflow as a plugin, distribute it through a marketplace, and decide what managed settings must enforce.' },
      { id: 'd7-o2', text: 'Choose the right Claude Code or Agent SDK permission mode, hooks, and subagent configuration for interactive and CI use.' },
      { id: 'd7-o3', text: 'Name the controls that keep humans accountable for AI-generated code.' },
    ],
  },
]

const TOTAL_OBJECTIVES = CCAR_P_OBJECTIVES.reduce((n, g) => n + g.objectives.length, 0)

// Domain display order for health chart (heaviest weight first)
const DOMAIN_DISPLAY_ORDER = [
  'Integration',
  'Solution Design & Architecture',
  'Evaluation, Testing & Optimization',
  'Governance, Safety & Risk Management',
  'Claude Models, Prompting & Context Engineering',
  'Developer Productivity & Operational Enablement',
  'Stakeholder Communication & Lifecycle Management',
]

// ── ReadinessGauge ─────────────────────────────────────────────────────────────
function ReadinessGauge({
  attempts,
  checklistTicked,
}: {
  attempts: AttemptRecord[]
  checklistTicked: number
}) {
  const bestPct =
    attempts.length > 0
      ? Math.max(...attempts.map(a => Math.round((a.rawScore / a.totalQuestions) * 100)))
      : 0

  const ticked = checklistTicked
  const checklistPct = Math.round((ticked / TOTAL_OBJECTIVES) * 100)

  const isReady = bestPct >= 85 && checklistPct >= 75
  const isClose = !isReady && (bestPct >= 70 || checklistPct >= 50)

  const statusLabel = isReady ? 'Ready to book ✓' : isClose ? 'Getting close' : 'Not ready yet'
  const statusColor = isReady
    ? 'bg-green-100 text-green-700 border-green-300'
    : isClose
    ? 'bg-amber-100 text-amber-700 border-amber-300'
    : 'bg-gray-100 text-gray-500 border-gray-200'
  const barColor = isReady ? 'bg-green-500' : isClose ? 'bg-amber-400' : 'bg-violet-400'
  const passPct = 85

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest">Readiness</h2>
        <span className={`text-xs font-bold px-3 py-1 rounded-full border ${statusColor}`}>
          {statusLabel}
        </span>
      </div>

      {/* Mock score bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
          <span>Best mock score</span>
          <span className="font-semibold text-gray-800">
            {attempts.length > 0 ? `${bestPct}%` : '—'}
          </span>
        </div>
        <div className="relative h-3 bg-gray-100 rounded-full overflow-visible">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${Math.min(bestPct, 100)}%` }}
          />
          {/* 85% threshold marker */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-slate-500 z-10"
            style={{ left: `${passPct}%` }}
            title="Target: 85%"
          >
            <div className="absolute -top-5 -translate-x-1/2 text-[10px] font-bold text-slate-500 whitespace-nowrap">
              85%
            </div>
          </div>
        </div>
      </div>

      {/* Checklist bar */}
      <div>
        <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
          <span>Part 7 checklist</span>
          <span className="font-semibold text-gray-800">{ticked} / {TOTAL_OBJECTIVES}</span>
        </div>
        <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-violet-400 transition-all"
            style={{ width: `${checklistPct}%` }}
          />
        </div>
      </div>

      {!isReady && (
        <p className="text-xs text-gray-400 mt-3">
          Target: 85% on a 70-question mock · 75%+ of checklist ticked
        </p>
      )}
    </div>
  )
}

// ── DomainHealth ───────────────────────────────────────────────────────────────
function DomainHealth({ attempts }: { attempts: AttemptRecord[] }) {
  if (attempts.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest mb-3">Domain Health</h2>
        <div className="text-center py-6 text-gray-400">
          <div className="text-2xl mb-2">📊</div>
          <div className="text-sm">Take a practice exam to see domain health</div>
        </div>
      </div>
    )
  }

  // Aggregate domain scores across all attempts
  const agg: Record<string, { correct: number; total: number }> = {}
  for (const a of attempts) {
    for (const [domain, s] of Object.entries(a.domainScores)) {
      if (!agg[domain]) agg[domain] = { correct: 0, total: 0 }
      agg[domain].correct += s.correct
      agg[domain].total += s.total
    }
  }

  const ordered = DOMAIN_DISPLAY_ORDER.map(d => ({
    domain: d,
    pct: agg[d] ? Math.round((agg[d].correct / agg[d].total) * 100) : null,
  })).filter(d => d.pct !== null)

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest mb-4">Domain Health</h2>
      <div className="space-y-2.5">
        {ordered.map(({ domain, pct }) => {
          const p = pct!
          const weak = p < 72
          return (
            <div key={domain}>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className={`font-medium ${weak ? 'text-amber-700' : 'text-gray-700'}`}>
                  {domain}
                </span>
                <span className={`font-bold ${weak ? 'text-amber-600' : 'text-green-600'}`}>{p}%</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${weak ? 'bg-amber-400' : 'bg-green-400'}`}
                  style={{ width: `${p}%` }}
                />
              </div>
              {weak && (
                <div className="text-[10px] text-amber-500 mt-0.5">Below 72% — needs work</div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── StudyPhases ────────────────────────────────────────────────────────────────
function StudyPhases({
  sets,
  onStartSet,
  onOpenResources,
  weakDomains,
  bestMockPct,
  phase2Done,
  phase3Done,
}: {
  sets: SetWithHistory[]
  onStartSet: (set: SetWithHistory, mode: ExamMode) => void
  onOpenResources: () => void
  weakDomains: string[]
  bestMockPct: number
  phase2Done: boolean
  phase3Done: boolean
}) {
  const [openPhases, setOpenPhases] = useState<Set<number>>(new Set([1]))

  const togglePhase = (n: number) =>
    setOpenPhases(prev => {
      const next = new Set(prev)
      next.has(n) ? next.delete(n) : next.add(n)
      return next
    })

  // Step 1 — Study Guide sets (Part 4 practice + Part 5 mock)
  const sgPart4Set = sets.find(s => s.id === 'sg-ccar-p-part4-practice')
  const sgPart5Set = sets.find(s => s.id === 'sg-ccar-p-part5-mock')
  const sgDomainSets = sets
    .filter(s => /^sg-ccar-p-d\d+-practice$/.test(s.id))
    .sort((a, b) => {
      const na = parseInt(a.id.replace(/^sg-ccar-p-d(\d+)-practice$/, '$1'))
      const nb = parseInt(b.id.replace(/^sg-ccar-p-d(\d+)-practice$/, '$1'))
      return na - nb
    })

  // Step 2 — Extra practice: everything that is NOT the Study Guide sets
  const extraDomainSets = sets.filter(s => s.id.startsWith('domain-'))
  const extraMockSets = sets.filter(
    s =>
      !s.id.startsWith('domain-') &&
      !s.id.startsWith('sg-') &&
      !s.id.toLowerCase().startsWith('curated'),
  )
  const extraCuratedSets = sets.filter(s => s.id.toLowerCase().startsWith('curated'))
  const extraTotalQ =
    extraDomainSets.reduce((n, s) => n + s.questionCount, 0) +
    extraMockSets.reduce((n, s) => n + s.questionCount, 0) +
    extraCuratedSets.reduce((n, s) => n + s.questionCount, 0)

  const phases = [
    {
      num: 1,
      week: 'Week 1',
      icon: '📖',
      title: 'Study Parts 2 & 3',
      desc: 'Read the foundations and domain concepts from the Complete Study Guide. After each section, explain it in your own words without looking. If you cannot explain a section, re-read it.',
      status: 'in-progress' as const,
      locked: false,
    },
    {
      num: 2,
      week: 'Weeks 2–3',
      icon: '✏️',
      title: 'Practice by Domain — Part 4',
      desc: `200 practice questions from Part 4 of the Complete Study Guide, covering all 7 exam domains with full per-choice explanations. Practice the full set in one go, or pick individual domains to focus on one area at a time.`,
      status: 'pending' as const,
      locked: false,
    },
    {
      num: 3,
      week: 'Week 3 end',
      icon: '🔁',
      title: 'Redo Weak Areas',
      desc: 'Go back through Part 4 and focus on the domains where you scored below 72%. Tick the Part 7 checklist below — re-study any objective you cannot tick confidently.',
      status: 'pending' as const,
      locked: !phase2Done,
    },
    {
      num: 4,
      week: 'Week 4',
      icon: '⏱️',
      title: 'Full Mock Exam — Part 5',
      desc: 'Take the Part 5 Mock Exam from the Complete Study Guide in a single sitting with a 120-minute timer — no notes, exam conditions. 70 questions, options reshuffled from Part 4. Aim for 60+ correct (85%) before booking. After finishing, review every miss using the Part 4 question references in the explanations.',
      status: (bestMockPct >= 85 ? 'done' : 'pending') as 'done' | 'pending',
      locked: !phase3Done,
    },
    {
      num: 5,
      week: 'After Phase 4 (optional)',
      icon: '🆕',
      title: 'Extra Practice — Additional Scenario Sets',
      desc: `Step 2: ${extraTotalQ} additional questions from the 4 Preparation Guide PDFs and curated scenario sets. These are separate from the Complete Study Guide — use them after completing Phases 2–4 to build broader exposure. Includes ${extraDomainSets.length} domain practice sets, ${extraMockSets.length} mock exams, and ${extraCuratedSets.length} curated scenario set${extraCuratedSets.length !== 1 ? 's' : ''}.`,
      status: 'pending' as const,
      locked: false,
    },
    {
      num: 6,
      week: 'Day before exam',
      icon: '⚡',
      title: 'Quick Review',
      desc: "Re-read Parts 3, 6, and the Glossary from the Complete Study Guide only. Don't cram new material.",
      status: 'pending' as const,
      locked: false,
    },
  ]

  const statusChip = (s: 'in-progress' | 'pending' | 'done' | 'locked') => {
    if (s === 'locked') return <span className="text-[10px] font-bold bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full">🔒 Locked</span>
    if (s === 'done') return <span className="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Done ✓</span>
    if (s === 'in-progress') return <span className="text-[10px] font-bold bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full">Start here</span>
    return <span className="text-[10px] font-semibold bg-gray-100 text-gray-400 px-2 py-0.5 rounded-full">Pending</span>
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest">Study Plan</h2>

      {phases.map(ph => (
        <div key={ph.num} className={`bg-white rounded-xl border overflow-hidden ${ph.locked ? 'border-gray-100 opacity-60' : 'border-gray-200'}`}>
          {/* Phase header */}
          <button
            onClick={() => { if (!ph.locked) togglePhase(ph.num) }}
            disabled={ph.locked}
            className={`w-full flex items-center gap-3 px-5 py-3.5 text-left transition-colors ${ph.locked ? 'cursor-not-allowed' : 'hover:bg-gray-50'}`}
          >
            <div className={`w-8 h-8 rounded-full text-white text-sm font-black flex items-center justify-center flex-shrink-0 ${ph.locked ? 'bg-gray-400' : 'bg-violet-600'}`}>
              {ph.locked ? '🔒' : ph.num}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-900">{ph.icon} {ph.title}</span>
                {statusChip(ph.locked ? 'locked' : ph.status)}
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">{ph.week}</div>
            </div>
            {!ph.locked && (
              <span className="text-gray-400 text-sm flex-shrink-0">
                {openPhases.has(ph.num) ? '▲' : '▼'}
              </span>
            )}
          </button>

          {/* Phase body */}
          {!ph.locked && openPhases.has(ph.num) && (
            <div className="border-t border-gray-100 px-5 py-4 bg-gray-50">
              <p className="text-sm text-gray-600 leading-relaxed mb-4">{ph.desc}</p>

              {/* Phase 1: resource link */}
              {ph.num === 1 && (
                <button
                  onClick={onOpenResources}
                  className="text-xs font-semibold bg-violet-600 text-white px-4 py-2 rounded-lg hover:bg-violet-700 transition-colors"
                >
                  Open Study Guide in Resources →
                </button>
              )}

              {/* Phase 2: Study Guide Part 4 — domain sets + full set */}
              {ph.num === 2 && (
                (sgPart4Set || sgDomainSets.length > 0) ? (
                  <div className="space-y-3">
                    {/* Domain-wise buttons */}
                    {sgDomainSets.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">By Domain</div>
                        <div className="flex flex-wrap gap-2">
                          {sgDomainSets.map(s => {
                            const domNum = s.id.replace(/^sg-ccar-p-d(\d+)-practice$/, 'D$1')
                            const shortTitle = s.title.replace(/^Part 4 – Domain \d+: /, '')
                            return (
                              <button
                                key={s.id}
                                onClick={() => onStartSet(s, 'practice')}
                                className="text-xs bg-white border border-violet-200 text-violet-700 font-medium px-3 py-1.5 rounded-lg hover:bg-violet-50 hover:border-violet-400 transition-colors"
                              >
                                <span className="font-bold">{domNum}</span> · {shortTitle} <span className="text-violet-400">({s.questionCount}Q)</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    {/* Full set */}
                    {sgPart4Set && (
                      <div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Full Set</div>
                        <button
                          onClick={() => onStartSet(sgPart4Set, 'practice')}
                          className="text-xs bg-violet-600 text-white font-semibold px-4 py-2 rounded-lg hover:bg-violet-700 transition-colors"
                        >
                          All 7 Domains — {sgPart4Set.questionCount}Q
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">Part 4 sets loading…</p>
                )
              )}

              {/* Phase 3: redo weak areas — link back to Part 4 */}
              {ph.num === 3 && (
                <div className="space-y-3">
                  {weakDomains.length > 0 && (
                    <p className="text-[11px] text-amber-600 font-medium">
                      Weak domains: {weakDomains.join(', ')}
                    </p>
                  )}
                  {sgPart4Set ? (
                    <button
                      onClick={() => onStartSet(sgPart4Set, 'practice')}
                      className="text-xs bg-amber-50 border border-amber-300 text-amber-800 font-medium px-3 py-1.5 rounded-lg hover:bg-amber-100 transition-colors"
                    >
                      Redo Part 4 Practice ({sgPart4Set.questionCount}Q)
                    </button>
                  ) : (
                    <p className="text-xs text-gray-400">
                      {sets.length > 0
                        ? 'Complete a practice exam first to identify weak areas.'
                        : 'No practice sets found.'}
                    </p>
                  )}
                </div>
              )}

              {/* Phase 4: Study Guide Part 5 mock */}
              {ph.num === 4 && (
                sgPart5Set ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-gray-600 font-medium min-w-0 flex-1 truncate">
                        {sgPart5Set.title}
                        <span className="text-gray-400 ml-1">({sgPart5Set.questionCount}Q)</span>
                      </span>
                      <div className="flex gap-1.5 flex-shrink-0">
                        <button
                          onClick={() => onStartSet(sgPart5Set, 'proctored')}
                          className="text-xs bg-violet-600 text-white font-semibold px-3 py-1.5 rounded-lg hover:bg-violet-700 transition-colors"
                        >
                          Proctored ⏱
                        </button>
                        <button
                          onClick={() => onStartSet(sgPart5Set, 'practice')}
                          className="text-xs bg-white border border-gray-300 text-gray-700 font-medium px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          Practice
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">Part 5 mock exam not found — run the extraction script first</p>
                )
              )}

              {/* Phase 5: extra practice — Vol 1-4 + curated sets */}
              {ph.num === 5 && (
                (extraDomainSets.length > 0 || extraMockSets.length > 0 || extraCuratedSets.length > 0) ? (
                  <div className="space-y-4">
                    {/* Domain practice sets */}
                    {extraDomainSets.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Domain Practice</div>
                        <div className="flex flex-wrap gap-2">
                          {extraDomainSets.map(s => (
                            <button
                              key={s.id}
                              onClick={() => onStartSet(s, 'practice')}
                              className="text-xs bg-white border border-violet-200 text-violet-700 font-medium px-3 py-1.5 rounded-lg hover:bg-violet-50 hover:border-violet-400 transition-colors"
                            >
                              {s.title} ({s.questionCount}Q)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {/* Mock exams */}
                    {extraMockSets.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Mock Exams (70Q each)</div>
                        <div className="space-y-2">
                          {extraMockSets.map(s => (
                            <div key={s.id} className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs text-gray-600 font-medium flex-1 min-w-0 truncate">{s.title}</span>
                              <div className="flex gap-1.5 flex-shrink-0">
                                <button
                                  onClick={() => onStartSet(s, 'proctored')}
                                  className="text-xs bg-emerald-600 text-white font-semibold px-3 py-1.5 rounded-lg hover:bg-emerald-700 transition-colors"
                                >
                                  Proctored ⏱
                                </button>
                                <button
                                  onClick={() => onStartSet(s, 'practice')}
                                  className="text-xs bg-white border border-gray-300 text-gray-700 font-medium px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                                >
                                  Practice
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {/* Curated scenario sets */}
                    {extraCuratedSets.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Curated Scenario Sets</div>
                        <div className="space-y-2">
                          {extraCuratedSets.map(s => {
                            const isMock = s.title.toLowerCase().includes('mock')
                            return (
                              <div key={s.id} className="flex items-center gap-2 flex-wrap">
                                <div className="flex-1 min-w-0">
                                  <span className="text-xs text-gray-700 font-medium truncate block">{s.title}</span>
                                  <span className="text-[10px] text-gray-400">{s.questionCount}Q · {isMock ? 'Mini mock' : 'Practice set'}</span>
                                </div>
                                <div className="flex gap-1.5 flex-shrink-0">
                                  <button
                                    onClick={() => onStartSet(s, 'proctored')}
                                    className="text-xs bg-emerald-600 text-white font-semibold px-3 py-1.5 rounded-lg hover:bg-emerald-700 transition-colors"
                                  >
                                    Proctored
                                  </button>
                                  <button
                                    onClick={() => onStartSet(s, 'practice')}
                                    className="text-xs bg-white border border-gray-300 text-gray-700 font-medium px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                                  >
                                    Practice
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">No additional practice sets found</p>
                )
              )}

              {/* Phase 6: quick review links */}
              {ph.num === 6 && (
                <div className="flex flex-wrap gap-2">
                  {[
                    'Part 3 — Key Concepts',
                    'Part 6 — Exam Strategy',
                    'Part 8 — Glossary',
                  ].map(label => (
                    <button
                      key={label}
                      onClick={onOpenResources}
                      className="text-xs bg-white border border-gray-300 text-gray-700 font-medium px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ── ObjectiveChecklist ─────────────────────────────────────────────────────────
function ObjectiveChecklist({
  state,
  onSetChecked,
  autoTicked,
  totalEffectiveTicked,
}: {
  state: Record<string, boolean>
  onSetChecked: (id: string, checked: boolean) => void
  autoTicked: Set<string>
  totalEffectiveTicked: number
}) {
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set())

  const toggleGroup = (domain: string) =>
    setOpenGroups(prev => {
      const next = new Set(prev)
      next.has(domain) ? next.delete(domain) : next.add(domain)
      return next
    })

  const isEffectivelyChecked = (id: string) => {
    if (state[id] === true) return true
    if (state[id] === false) return false
    return autoTicked.has(id)
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest">
            Part 7 Checklist — 39 Objectives
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Tick each when you can answer it without notes · domains scoring ≥72% are auto-ticked
          </p>
        </div>
        <div className="text-right">
          <div className="text-lg font-black text-violet-600">{totalEffectiveTicked}<span className="text-sm font-normal text-gray-400"> / {TOTAL_OBJECTIVES}</span></div>
          <div className="text-[10px] text-gray-400">objectives</div>
        </div>
      </div>

      {/* Domain groups */}
      <div className="space-y-2">
        {CCAR_P_OBJECTIVES.map(group => {
          const groupTicked = group.objectives.filter(o => isEffectivelyChecked(o.id)).length
          const isOpen = openGroups.has(group.domain)
          const allDone = groupTicked === group.objectives.length
          const isAutoDomain = group.objectives.every(o => autoTicked.has(o.id))

          return (
            <div key={group.domain} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <button
                onClick={() => toggleGroup(group.domain)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors"
              >
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black flex-shrink-0 ${allDone ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                  {allDone ? '✓' : groupTicked > 0 ? groupTicked : group.objectives.length}
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-semibold text-gray-800">{group.domain}</span>
                  <span className="ml-2 text-[10px] text-gray-400">{group.weight}%</span>
                  {isAutoDomain && <span className="ml-2 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">auto ✓</span>}
                </div>
                <span className={`text-xs font-semibold flex-shrink-0 ${allDone ? 'text-violet-600' : 'text-gray-400'}`}>
                  {groupTicked}/{group.objectives.length}
                </span>
                <span className="text-gray-400 text-sm flex-shrink-0 ml-1">
                  {isOpen ? '▲' : '▼'}
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-gray-100 divide-y divide-gray-50">
                  {group.objectives.map(obj => {
                    const checked = isEffectivelyChecked(obj.id)
                    const isAuto = autoTicked.has(obj.id) && state[obj.id] !== true && state[obj.id] !== false
                    return (
                      <label
                        key={obj.id}
                        className="flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-violet-50 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onSetChecked(obj.id, !checked)}
                          className="mt-0.5 w-4 h-4 flex-shrink-0 accent-violet-600 cursor-pointer"
                        />
                        <span className={`text-sm leading-relaxed flex-1 ${checked ? 'text-violet-700 line-through opacity-60' : 'text-gray-700'}`}>
                          {obj.text}
                          {isAuto && <span className="ml-2 text-[10px] font-bold text-emerald-600 not-italic no-underline">(auto)</span>}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Main export ────────────────────────────────────────────────────────────────
export interface StudyPathTabProps {
  certColor: string
  attempts: AttemptRecord[]
  sets: SetWithHistory[]
  onStartSet: (set: SetWithHistory, mode: ExamMode) => void
  onOpenResources: () => void
  onRescan?: () => Promise<void>
}

export function StudyPathTab({
  attempts,
  sets,
  onStartSet,
  onOpenResources,
  onRescan,
}: StudyPathTabProps) {
  const { state, setChecked } = useChecklist()

  // Auto-rescan once whenever sg- sets are incomplete (Part 4 or D1-D7 missing)
  const hasPart4 = sets.some(s => s.id === 'sg-ccar-p-part4-practice')
  const hasDomainSets = sets.some(s => /^sg-ccar-p-d\d+-practice$/.test(s.id))
  const rescannedRef = useRef(false)
  useEffect(() => {
    if ((!hasPart4 || !hasDomainSets) && onRescan && !rescannedRef.current) {
      rescannedRef.current = true
      onRescan()
    }
  }, [hasPart4, hasDomainSets, onRescan])

  const bestMockPct =
    attempts.length > 0
      ? Math.max(...attempts.map(a => Math.round((a.rawScore / a.totalQuestions) * 100)))
      : 0

  // Aggregate domain pct across all attempts
  const domainAgg: Record<string, { correct: number; total: number }> = {}
  for (const a of attempts) {
    for (const [domain, s] of Object.entries(a.domainScores)) {
      if (!domainAgg[domain]) domainAgg[domain] = { correct: 0, total: 0 }
      domainAgg[domain].correct += s.correct
      domainAgg[domain].total += s.total
    }
  }
  const weakDomains = Object.entries(domainAgg)
    .filter(([, s]) => Math.round((s.correct / s.total) * 100) < 72)
    .map(([d]) => d)

  // Phase locking: Phase 3 unlocks after ≥1 Part 4 attempt; Phase 4 after ≥2
  const part4Attempts = attempts.filter(a => a.sourceLabel.includes('Part 4'))
  const phase2Done = part4Attempts.length >= 1
  const phase3Done = part4Attempts.length >= 2

  // Auto-tick objectives for domains scoring ≥72%
  const autoTicked = new Set<string>()
  for (const group of CCAR_P_OBJECTIVES) {
    const agg = domainAgg[group.domain]
    if (agg && Math.round((agg.correct / agg.total) * 100) >= 72) {
      for (const obj of group.objectives) autoTicked.add(obj.id)
    }
  }

  // Effective ticked count: manual true OR (auto and not manually false)
  const effectiveTicked = CCAR_P_OBJECTIVES.flatMap(g => g.objectives).filter(o => {
    if (state[o.id] === true) return true
    if (state[o.id] === false) return false
    return autoTicked.has(o.id)
  }).length

  return (
    <div className="space-y-6 max-w-3xl">
      <ReadinessGauge attempts={attempts} checklistTicked={effectiveTicked} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DomainHealth attempts={attempts} />
        <div className="bg-violet-50 border border-violet-100 rounded-xl p-4 flex flex-col gap-2 justify-center">
          <div className="text-xs font-black text-violet-600 uppercase tracking-widest">Exam Facts</div>
          <div className="text-sm text-gray-700 space-y-1">
            <div><span className="font-semibold">Format:</span> 70 scenario-based MCQ (60 scored + 10 unscored)</div>
            <div><span className="font-semibold">Time:</span> 120 minutes · ~1 min 40 sec per question</div>
            <div><span className="font-semibold">Passing:</span> 720 / 1000 scale</div>
            <div><span className="font-semibold">Target:</span> 85% on mock (60+/70) before booking</div>
          </div>
        </div>
      </div>

      <StudyPhases
        sets={sets}
        onStartSet={onStartSet}
        onOpenResources={onOpenResources}
        weakDomains={weakDomains}
        bestMockPct={bestMockPct}
        phase2Done={phase2Done}
        phase3Done={phase3Done}
      />

      <div className="border-t border-gray-200 pt-6">
        <ObjectiveChecklist
          state={state}
          onSetChecked={setChecked}
          autoTicked={autoTicked}
          totalEffectiveTicked={effectiveTicked}
        />
      </div>
    </div>
  )
}
