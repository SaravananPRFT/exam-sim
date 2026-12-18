'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { QuestionSet, ExamMode, AttemptRecord, Certification } from '@/types/exam'
import { useHistory } from '@/lib/useHistory'
import { StudyPathTab } from '@/components/StudyPathTab'

type SetWithHistory = QuestionSet & { bestAttempt?: AttemptRecord; attemptCount: number }

// ── Colour tokens per cert.color ──────────────────────────────────────────────
const CERT_COLORS: Record<string, {
  bar: string; border: string; activeBorder: string; activeBg: string
  dot: string; label: string; labelMuted: string
  tabActive: string; btn: string; badgeBg: string
}> = {
  indigo: {
    bar: 'bg-indigo-500', border: 'border-indigo-200', activeBorder: 'border-indigo-400',
    activeBg: 'bg-indigo-50', dot: 'bg-indigo-500', label: 'text-indigo-700', labelMuted: 'text-indigo-400',
    tabActive: 'border-indigo-600 text-indigo-700', btn: 'bg-indigo-600 hover:bg-indigo-700',
    badgeBg: 'bg-indigo-100 text-indigo-700',
  },
  violet: {
    bar: 'bg-violet-500', border: 'border-violet-200', activeBorder: 'border-violet-400',
    activeBg: 'bg-violet-50', dot: 'bg-violet-500', label: 'text-violet-700', labelMuted: 'text-violet-400',
    tabActive: 'border-violet-600 text-violet-700', btn: 'bg-violet-600 hover:bg-violet-700',
    badgeBg: 'bg-violet-100 text-violet-700',
  },
  teal: {
    bar: 'bg-teal-500', border: 'border-teal-200', activeBorder: 'border-teal-400',
    activeBg: 'bg-teal-50', dot: 'bg-teal-500', label: 'text-teal-700', labelMuted: 'text-teal-400',
    tabActive: 'border-teal-600 text-teal-700', btn: 'bg-teal-600 hover:bg-teal-700',
    badgeBg: 'bg-teal-100 text-teal-700',
  },
  emerald: {
    bar: 'bg-emerald-500', border: 'border-emerald-200', activeBorder: 'border-emerald-400',
    activeBg: 'bg-emerald-50', dot: 'bg-emerald-500', label: 'text-emerald-700', labelMuted: 'text-emerald-400',
    tabActive: 'border-emerald-600 text-emerald-700', btn: 'bg-emerald-600 hover:bg-emerald-700',
    badgeBg: 'bg-emerald-100 text-emerald-700',
  },
  default: {
    bar: 'bg-gray-400', border: 'border-gray-200', activeBorder: 'border-gray-400',
    activeBg: 'bg-gray-50', dot: 'bg-gray-400', label: 'text-gray-700', labelMuted: 'text-gray-400',
    tabActive: 'border-gray-600 text-gray-700', btn: 'bg-gray-600 hover:bg-gray-700',
    badgeBg: 'bg-gray-100 text-gray-700',
  },
}

function cc(cert: Certification | undefined) {
  return CERT_COLORS[cert?.color ?? ''] ?? CERT_COLORS.default
}

// ── Resources data ────────────────────────────────────────────────────────────
interface ResourceItem { filename: string; title: string; description: string }
const CERT_RESOURCES: Record<string, ResourceItem[]> = {
  'ccar-p': [
    { filename: 'CCAR-P 1 Exam Overview.pdf',                                   title: 'Exam Overview',                      description: 'Exam scope, format, and domain weights' },
    { filename: 'CCAR-P 2 Study Notes.pdf',                                     title: 'Study Notes',                        description: 'Curated notes aligned to all seven domains' },
    { filename: 'CCAR-P 3 Cheat Sheet.pdf',                                     title: 'Cheat Sheet',                        description: 'Quick-reference for key concepts and frameworks' },
    { filename: 'CCAR-P 4 Practice Questions.pdf',                              title: 'Practice Questions',                 description: 'Practice question set covering all domains' },
    { filename: 'CCAR-P 5 Exam.pdf',                                            title: 'Mock Exam 1',                        description: 'Full-length mock exam set 1' },
    { filename: 'CCAR-P 6 exam.pdf',                                            title: 'Mock Exam 2',                        description: 'Full-length mock exam set 2' },
    { filename: 'CCAR-P 7 Exam 3.pdf',                                          title: 'Mock Exam 3',                        description: 'Full-length mock exam set 3' },
    { filename: 'CCAR-P 8 Official Exam Guide.pdf',                             title: 'Official Exam Guide',                description: 'Comprehensive domain-by-domain coverage' },
    { filename: 'CCAR-P Complete Study Guide - Curated QnA.pdf',                title: 'Complete Study Guide (Curated Q&A)', description: 'Complete study guide with curated Q&A' },
    { filename: '1.CCAR-P Complete Preparation Guide with Curated QnA.pdf',     title: 'Preparation Guide Vol 1',            description: 'Scenario-based preparation guide with curated Q&A' },
    { filename: '2.CCAR-P Preparation with Curated QnA.pdf',                    title: 'Preparation Guide Vol 2',            description: 'Additional scenario-based Q&A set' },
    { filename: '3. CCAR-P with Curated QnA.pdf',                               title: 'Preparation Guide Vol 3',            description: 'Additional scenario-based Q&A set' },
    { filename: '4.CCAR-P with Curated QnA.pdf',                                title: 'Preparation Guide Vol 4',            description: 'Additional scenario-based Q&A set' },
  ],
  'ccar-f': [
    { filename: 'Domain_1_Agentic_Architecture_Orchestration.pdf',              title: 'Domain 1 – Agentic Architecture',    description: 'Agentic architecture and orchestration patterns' },
    { filename: 'Domain_2_Tool_Design_MCP_Integration.pdf',                     title: 'Domain 2 – Tool Design & MCP',       description: 'Tool design and MCP integration deep-dive' },
    { filename: 'Domain_3_Claude_Code_Configuration_Workflows.pdf',             title: 'Domain 3 – Claude Code',             description: 'Claude Code configuration and workflows' },
    { filename: 'Domain_4_Prompt_Engineering_Structured_Output.pdf',            title: 'Domain 4 – Prompt Engineering',      description: 'Prompt engineering and structured output techniques' },
    { filename: 'Domain_5_ Context_Management_Reliability.pdf',                 title: 'Domain 5 – Context & Reliability',   description: 'Context management and reliability strategies' },
    { filename: 'CCAR-F_Ultimate_Cheat_Sheet_v2.docx',                          title: 'Ultimate Cheat Sheet',               description: 'All-in-one CCAR-F Bible cheat sheet (v2)' },
    { filename: 'Part 4 – CCA-F Exam Traps, Keywords _ Decision Trees.html',   title: 'Exam Traps & Decision Trees',        description: 'Key traps, keywords, and decision trees for exam day' },
    { filename: 'Perficient-CCA-F -Help DOC.pdf',                               title: 'Perficient Help Doc',                description: 'Perficient CCA-F help and reference document' },
    { filename: 'AI_Teacher_Coach_5_level_of_Clude_0_to_AI_Hero_Make_Prompt.txt', title: 'AI Teacher Coach – Prompt Guide',  description: '5-level Claude learning path: 0 to AI Hero prompt guide' },
  ],
}

// ── CertCard ──────────────────────────────────────────────────────────────────
function CertCard({
  cert, active, selectable, totalSets, totalQuestions, bestScore, attemptCount, onSelect,
}: {
  cert: Certification; active: boolean; selectable: boolean
  totalSets?: number; totalQuestions?: number; attemptCount: number
  bestScore?: { score: number; passed: boolean }
  onSelect: () => void
}) {
  const c = cc(cert)
  // Split "CCAR-P – Practitioner" into short ID and subtitle
  const sep = cert.name.includes('–') ? '–' : cert.name.includes('—') ? '—' : null
  const shortId = sep ? cert.name.split(sep)[0].trim() : cert.name
  const subtitle = sep ? cert.name.split(sep).slice(1).join(sep).trim() : (cert.description ?? '')

  return (
    <button
      onClick={onSelect}
      disabled={!selectable}
      className={`group flex flex-col text-left rounded-xl overflow-hidden transition-all duration-150 w-52 flex-shrink-0
        ${active
          ? `border-2 ${c.activeBorder} ${c.activeBg} shadow-md`
          : `border border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm`
        }`}
    >
      {/* Top colour bar */}
      <div className={`h-1.5 w-full flex-shrink-0 ${active ? c.bar : 'bg-gray-100 group-hover:bg-gray-200'} transition-colors`} />

      <div className="px-4 pt-3 pb-4 flex flex-col flex-1 gap-1">
        {/* Title row — badge is INLINE, no absolute positioning */}
        <div className="flex items-center justify-between gap-2">
          <span className={`text-base font-black tracking-tight ${active ? c.label : 'text-gray-800'}`}>
            {shortId}
          </span>
          {active && (
            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-widest flex-shrink-0 ${c.badgeBg}`}>
              Active
            </span>
          )}
        </div>

        {/* Subtitle */}
        <div className="text-[11px] text-gray-500 leading-snug">
          {subtitle}
        </div>

        {/* Divider + Stats */}
        <div className="mt-auto pt-3 border-t border-gray-100 space-y-1">
          <div className="text-[11px] text-gray-400">
            {totalSets != null ? `${totalSets} sets · ${totalQuestions?.toLocaleString()}Q` : '—'}
          </div>
          {bestScore ? (
            <div className={`text-[11px] font-semibold ${bestScore.passed ? 'text-green-600' : 'text-red-500'}`}>
              Best {bestScore.score} {bestScore.passed ? '✓' : '✗'}
              <span className="font-normal text-gray-400 ml-1">({attemptCount}×)</span>
            </div>
          ) : (
            <div className="text-[11px] text-gray-300 italic">Not attempted</div>
          )}
        </div>
      </div>
    </button>
  )
}

// ── SetCard ───────────────────────────────────────────────────────────────────
function SetCard({
  set, certColor, selected, onToggle, onStart,
}: {
  set: SetWithHistory; certColor: string; selected: boolean
  onToggle: () => void; onStart: (mode: ExamMode) => void
}) {
  const c = CERT_COLORS[certColor] ?? CERT_COLORS.default
  const isDomain     = set.id.startsWith('domain-')
  const isCurated    = set.id.toLowerCase().startsWith('curated')
  const isStudyGuide = set.id.startsWith('sg-')
  const typeLabel = isDomain ? 'Domain Bank' : isCurated ? 'Curated' : isStudyGuide ? 'Study Guide' : 'Mock Exam'
  const typeCls   = isDomain ? 'bg-blue-50 text-blue-600' : isCurated ? 'bg-amber-50 text-amber-700' : isStudyGuide ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-500'
  const isImportant = (set.rating ?? 3) >= 5
  const domainCount = Object.keys(set.domainBreakdown).length

  return (
    <div className={`bg-white rounded-xl border-2 p-4 flex flex-col gap-3 transition-all duration-150
      ${selected ? `${c.activeBorder} shadow-sm` : 'border-gray-200 hover:border-gray-300 hover:shadow-sm'}`}
    >
      {/* Header */}
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox" checked={selected} onChange={onToggle}
          className="w-4 h-4 mt-0.5 flex-shrink-0 cursor-pointer accent-indigo-600"
        />
        <div className="flex-1 min-w-0 cursor-pointer" onClick={onToggle}>
          <div className="font-semibold text-gray-900 text-sm leading-snug">{set.title}</div>
          <div className="flex items-center gap-2 mt-1.5">
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${typeCls}`}>{typeLabel}</span>
            {isImportant && <span className="text-[10px] text-amber-600">★ Important</span>}
            <span className="text-[10px] text-gray-400">{domainCount} domains</span>
          </div>
        </div>
        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full font-bold flex-shrink-0 tabular-nums mt-0.5">
          {set.questionCount}Q
        </span>
      </div>

      {/* Attempt status */}
      <div className="text-xs">
        {set.bestAttempt ? (
          <div className="flex items-center justify-between">
            <span className={`font-semibold ${set.bestAttempt.passed ? 'text-green-600' : 'text-red-500'}`}>
              Best: {set.bestAttempt.scaledScore}/1000 · {set.bestAttempt.passed ? 'PASS' : 'FAIL'}
            </span>
            <span className="text-gray-400">{set.attemptCount}×</span>
          </div>
        ) : (
          <span className="text-gray-400">Not attempted</span>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-0.5">
        <button onClick={() => onStart('proctored')}
          className={`flex-1 text-white text-xs font-semibold py-2 rounded-lg transition-colors ${c.btn}`}>
          Proctored
        </button>
        <button onClick={() => onStart('practice')}
          className="flex-1 text-gray-700 text-xs font-semibold py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 transition-colors">
          Practice
        </button>
      </div>
    </div>
  )
}

// ── ResourcesTab ──────────────────────────────────────────────────────────────
function ResourcesTab({ certId, certColor }: { certId: string; certColor: string }) {
  const c = CERT_COLORS[certColor] ?? CERT_COLORS.default
  const resources = CERT_RESOURCES[certId] ?? []
  if (resources.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <div className="text-3xl mb-3">📂</div>
        <div className="font-medium text-sm">No resources for this certification yet</div>
        <div className="text-xs mt-1 text-gray-300">
          Drop PDFs into <code className="bg-gray-100 text-gray-500 px-1 py-0.5 rounded font-mono">public/resources/{certId}/</code>
        </div>
      </div>
    )
  }
  return (
    <div>
      <p className="text-sm text-gray-500 mb-5">
        {resources.length} reference files · <span className="font-medium text-gray-700">{certId.toUpperCase()}</span>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {resources.map(r => (
          <a
            key={r.filename}
            href={`/resources/${certId}/${encodeURIComponent(r.filename)}`}
            target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-4 bg-white rounded-xl border border-gray-200 px-4 py-3.5 hover:border-gray-300 hover:shadow-sm transition-all group"
          >
            <div className={`w-9 h-9 rounded-lg ${c.activeBg} flex items-center justify-center text-lg flex-shrink-0`}>
              📄
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-gray-900 text-sm">{r.title}</div>
              <div className="text-xs text-gray-500 mt-0.5 truncate">{r.description}</div>
            </div>
            <span className={`text-xs font-semibold ${c.label} opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0`}>
              Open →
            </span>
          </a>
        ))}
      </div>
    </div>
  )
}

// ── PastAttemptsTab ───────────────────────────────────────────────────────────
function PastAttemptsTab({ attempts }: { attempts: AttemptRecord[] }) {
  const router = useRouter()
  if (attempts.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <div className="text-3xl mb-3">📋</div>
        <div className="font-medium text-sm">No attempts for this certification yet</div>
        <div className="text-xs mt-1 text-gray-300">Start a proctored exam to track your progress here.</div>
      </div>
    )
  }
  const sorted = [...attempts].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200 text-left">
            <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Date</th>
            <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Exam</th>
            <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Mode</th>
            <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Score</th>
            <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Raw</th>
            <th className="px-4 py-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {sorted.map(a => (
            <tr key={a.sessionId} className="hover:bg-gray-50 transition-colors">
              <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                {new Date(a.submittedAt).toLocaleString()}
              </td>
              <td className="px-4 py-3 text-sm font-medium text-gray-800">{a.sourceLabel}</td>
              <td className="px-4 py-3">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  a.mode === 'proctored' ? 'bg-slate-100 text-slate-600' : 'bg-teal-50 text-teal-700'
                }`}>{a.mode}</span>
              </td>
              <td className="px-4 py-3">
                <span className={`font-bold text-sm ${a.passed ? 'text-green-600' : 'text-red-600'}`}>
                  {a.scaledScore}/1000
                </span>
                <span className={`ml-1.5 text-[10px] font-black px-1.5 py-0.5 rounded ${
                  a.passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                }`}>{a.passed ? 'PASS' : 'FAIL'}</span>
              </td>
              <td className="px-4 py-3 text-xs text-gray-500 tabular-nums">
                {a.rawScore}/{a.totalQuestions} ({Math.round((a.rawScore / a.totalQuestions) * 100)}%)
              </td>
              <td className="px-4 py-3">
                <button onClick={() => router.push(`/results/${a.sessionId}`)}
                  className="text-indigo-600 hover:text-indigo-800 text-xs font-semibold">
                  Review →
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function LobbyPage() {
  const router = useRouter()
  const { attempts } = useHistory()

  const [certs, setCerts] = useState<Certification[]>([])
  const [activeCertId, setActiveCertId] = useState<string>('')
  const [rawSets, setRawSets] = useState<QuestionSet[]>([])
  const [loading, setLoading] = useState(true)
  const [rescanning, setRescanning] = useState(false)
  const [activeTab, setActiveTab] = useState<'sets' | 'builder' | 'resources' | 'history' | 'study-path'>('sets')

  const [selectedSetIds, setSelectedSetIds] = useState<Set<string>>(new Set())
  const [questionCount, setQuestionCount] = useState(65)
  const [builderMode, setBuilderMode] = useState<ExamMode>('proctored')
  const [randomizeQ, setRandomizeQ] = useState(true)
  const [randomizeO, setRandomizeO] = useState(false)
  const [timerMinutes, setTimerMinutes] = useState(120)
  const [generating, setGenerating] = useState(false)

  const activeCert = certs.find(c => c.id === activeCertId)
  const c = cc(activeCert)

  // Attempts filtered to active cert only
  const certAttempts = attempts.filter(a => a.certId === activeCertId)
  const bestCertAttempt = [...certAttempts].sort((a, b) => b.scaledScore - a.scaledScore)[0]

  const sets: SetWithHistory[] = rawSets.map(s => {
    const sa = attempts.filter(a => a.certId === s.certId && a.sourceLabel === s.title)
    const best = sa.sort((a, b) => b.scaledScore - a.scaledScore)[0]
    return { ...s, bestAttempt: best, attemptCount: sa.length }
  })

  useEffect(() => {
    fetch('/api/certs')
      .then(r => r.json())
      .then(({ certs: list }: { certs: Certification[] }) => {
        setCerts(list)
        if (list.length > 0) setActiveCertId(list[0].id)
      })
  }, [])

  useEffect(() => {
    if (!activeCertId) return
    setLoading(true)
    fetch(`/api/certs/${activeCertId}/sets`)
      .then(r => r.json())
      .then(({ sets: s }: { sets: QuestionSet[] }) => {
        setRawSets(s)
        setSelectedSetIds(new Set())
        setLoading(false)
      })
  }, [activeCertId])

  const handleRescan = async () => {
    if (!activeCertId) return
    setRescanning(true)
    const r = await fetch(`/api/certs/${activeCertId}/sets`, { method: 'POST' })
    const data = await r.json()
    setRawSets(data.sets)
    setRescanning(false)
  }

  const startSingleSet = async (set: SetWithHistory, mode: ExamMode) => {
    const r = await fetch('/api/sessions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certId: activeCertId, setIds: [set.id],
        settings: { mode, randomizeQuestions: false, randomizeOptions: false, timerMinutes: 120 },
        sourceLabel: set.title,
      }),
    })
    const { session } = await r.json()
    router.push(`/exam/${session.id}`)
  }

  const toggleSet = (id: string) => {
    setSelectedSetIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  const totalSelectedQ = sets.filter(s => selectedSetIds.has(s.id)).reduce((n, s) => n + s.questionCount, 0)
  const totalQ = sets.reduce((n, s) => n + s.questionCount, 0)

  const handleGenerateExam = async () => {
    if (selectedSetIds.size === 0) return
    setGenerating(true)
    const setIds = Array.from(selectedSetIds)
    const label = setIds.length === 1
      ? sets.find(s => s.id === setIds[0])?.title ?? setIds[0]
      : `Custom (${Math.min(questionCount, totalSelectedQ)}Q from ${setIds.length} sets)`
    const r = await fetch('/api/sessions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certId: activeCertId, setIds,
        questionCount: Math.min(questionCount, totalSelectedQ),
        settings: { mode: builderMode, randomizeQuestions: randomizeQ, randomizeOptions: randomizeO, timerMinutes },
        sourceLabel: label,
      }),
    })
    const { session } = await r.json()
    router.push(`/exam/${session.id}`)
  }

  const mockSets   = sets.filter(s => !s.id.startsWith('domain-'))
  const domainSets = sets.filter(s => s.id.startsWith('domain-'))

  type TabId = 'sets' | 'builder' | 'resources' | 'history' | 'study-path'
  const baseTabs: { id: TabId; label: string }[] = [
    { id: 'sets',      label: 'All Sets' },
    { id: 'builder',   label: 'Build Custom Exam' },
    { id: 'resources', label: 'Resources' },
    { id: 'history',   label: certAttempts.length > 0 ? `Past Attempts (${certAttempts.length})` : 'Past Attempts' },
  ]
  const tabs = activeCertId === 'ccar-p'
    ? [...baseTabs, { id: 'study-path' as TabId, label: 'Study Path' }]
    : baseTabs

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* ── Top navigation bar ── */}
      <header className="bg-slate-900 text-white px-6 py-0 h-14 flex items-center shadow-lg sticky top-0 z-30">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-4">
          <h1 className="font-black text-base tracking-tight">Exam Simulator</h1>
          <div className="flex items-center gap-2">
            <button onClick={handleRescan} disabled={rescanning || !activeCertId}
              className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 font-medium">
              {rescanning ? '⟳ Scanning…' : '⟳ Rescan'}
            </button>
            <label className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-1.5 rounded-lg cursor-pointer transition-colors font-medium">
              ↑ Upload HTML
              <input type="file" accept=".html" className="hidden" onChange={async e => {
                const file = e.target.files?.[0]
                if (!file) return
                const fd = new FormData()
                fd.append('file', file)
                if (activeCertId) fd.append('certId', activeCertId)
                await fetch('/api/upload', { method: 'POST', body: fd })
                handleRescan()
              }} />
            </label>
            <button onClick={() => router.push('/analytics')}
              className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-1.5 rounded-lg transition-colors font-medium">
              Analytics
            </button>
          </div>
        </div>
      </header>

      {/* ── Certification selector ── */}
      {certs.length > 0 && (
        <div className="bg-white border-b border-gray-200 px-6 py-5">
          <div className="max-w-7xl mx-auto">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Select Certification</p>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {certs.map(cert => {
                const ca = attempts.filter(a => a.certId === cert.id)
                const best = [...ca].sort((a, b) => b.scaledScore - a.scaledScore)[0]
                return (
                  <CertCard
                    key={cert.id}
                    cert={cert}
                    active={cert.id === activeCertId}
                    selectable={certs.length > 1}
                    totalSets={cert.id === activeCertId ? rawSets.length : undefined}
                    totalQuestions={cert.id === activeCertId ? totalQ : undefined}
                    attemptCount={ca.length}
                    bestScore={best ? { score: best.scaledScore, passed: best.passed } : undefined}
                    onSelect={() => { setActiveCertId(cert.id); setActiveTab('sets') }}
                  />
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── Tabs + context strip ── */}
      {activeCert && !loading && (
        <div className="bg-white border-b border-gray-200 px-6 sticky top-14 z-20 shadow-sm">
          <div className="max-w-7xl mx-auto">
            {/* Context strip */}
            <div className="flex items-center justify-between py-2 gap-4">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${c.dot}`} />
                <span className={`font-bold text-sm truncate ${c.label}`}>{activeCert.name}</span>
                <span className="text-gray-300 hidden sm:inline">·</span>
                <span className="text-xs text-gray-400 hidden sm:inline whitespace-nowrap">
                  {sets.length} sets · {totalQ.toLocaleString()}Q
                </span>
              </div>
              <div className="flex-shrink-0 text-xs">
                {bestCertAttempt ? (
                  <span className={`font-semibold ${bestCertAttempt.passed ? 'text-green-600' : 'text-red-500'}`}>
                    Best {bestCertAttempt.scaledScore} {bestCertAttempt.passed ? '✓' : '✗'}
                    <span className="font-normal text-gray-400 ml-1">({certAttempts.length}×)</span>
                  </span>
                ) : (
                  <span className="text-gray-400 italic">No attempts yet</span>
                )}
              </div>
            </div>
            {/* Tab row */}
            <div className="flex gap-0 -mb-px">
              {tabs.map(tab => (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === tab.id ? c.tabActive : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                  }`}>
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Main content ── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8">

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className={`w-7 h-7 rounded-full border-2 border-t-transparent animate-spin ${c.activeBorder}`} />
            <span className="text-gray-400 text-sm">Loading question bank…</span>
          </div>

        ) : activeTab === 'sets' ? (
          <>
            {/* Selection action bar */}
            {selectedSetIds.size > 0 && (
              <div className={`flex items-center justify-between mb-5 px-4 py-2.5 rounded-xl ${c.activeBg} border ${c.border}`}>
                <span className={`text-sm font-medium ${c.label}`}>
                  {selectedSetIds.size} set{selectedSetIds.size > 1 ? 's' : ''} selected · {totalSelectedQ.toLocaleString()}Q available
                </span>
                <button onClick={() => setActiveTab('builder')}
                  className={`text-xs font-bold text-white px-3 py-1.5 rounded-lg transition-colors ${c.btn}`}>
                  Build Exam →
                </button>
              </div>
            )}

            {/* Stats line */}
            <p className="text-sm text-gray-500 mb-6">
              <span className="font-semibold text-gray-900">{totalQ.toLocaleString()}</span> questions across{' '}
              <span className="font-semibold text-gray-900">{sets.length}</span> sets
            </p>

            {/* Full Mock Exams */}
            {mockSets.length > 0 && (
              <section className="mb-10">
                <div className="flex items-center gap-3 mb-4">
                  <h2 className="text-xs font-black text-gray-500 uppercase tracking-widest">Full Mock Exams</h2>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${c.badgeBg}`}>
                    {mockSets.length} sets · {mockSets.reduce((n, s) => n + s.questionCount, 0)}Q
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {mockSets.map(s => (
                    <SetCard key={s.id} set={s} certColor={activeCert?.color ?? 'default'}
                      selected={selectedSetIds.has(s.id)} onToggle={() => toggleSet(s.id)}
                      onStart={mode => startSingleSet(s, mode)} />
                  ))}
                </div>
              </section>
            )}

            {/* Domain Study Banks */}
            {domainSets.length > 0 && (
              <section>
                <div className="flex items-center gap-3 mb-2">
                  <h2 className="text-xs font-black text-gray-500 uppercase tracking-widest">Domain Study Banks</h2>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                    {domainSets.length} banks · {domainSets.reduce((n, s) => n + s.questionCount, 0)}Q
                  </span>
                </div>
                <p className="text-xs text-gray-400 mb-4">
                  Full question pools (~180Q each). Mock Exams above draw 70Q from these banks — use the banks to study all topics before timed practice.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {domainSets.map(s => (
                    <SetCard key={s.id} set={s} certColor={activeCert?.color ?? 'default'}
                      selected={selectedSetIds.has(s.id)} onToggle={() => toggleSet(s.id)}
                      onStart={mode => startSingleSet(s, mode)} />
                  ))}
                </div>
              </section>
            )}

            {/* Fallback: no domain/mock split */}
            {mockSets.length === 0 && domainSets.length === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {sets.map(s => (
                  <SetCard key={s.id} set={s} certColor={activeCert?.color ?? 'default'}
                    selected={selectedSetIds.has(s.id)} onToggle={() => toggleSet(s.id)}
                    onStart={mode => startSingleSet(s, mode)} />
                ))}
              </div>
            )}
          </>

        ) : activeTab === 'resources' ? (
          <ResourcesTab certId={activeCertId} certColor={activeCert?.color ?? 'default'} />

        ) : activeTab === 'builder' ? (
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-gray-900 mb-6">Build Custom Exam</h2>

            <section className="bg-white rounded-xl border border-gray-200 p-5 mb-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-800 text-sm">Select Question Sets</h3>
                <div className="flex gap-3 text-xs">
                  <button onClick={() => setSelectedSetIds(new Set(sets.map(s => s.id)))}
                    className={`font-semibold ${c.label} hover:underline`}>All</button>
                  <button onClick={() => setSelectedSetIds(new Set())}
                    className="text-gray-400 hover:underline">Clear</button>
                </div>
              </div>

              {mockSets.length > 0 && (
                <div className="mb-4">
                  <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Mock Exams</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {mockSets.map(s => (
                      <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer p-2 rounded-lg hover:bg-gray-50">
                        <input type="checkbox" checked={selectedSetIds.has(s.id)} onChange={() => toggleSet(s.id)} className="accent-indigo-600" />
                        <span className="text-gray-700 truncate">{s.title}</span>
                        <span className="text-gray-400 flex-shrink-0">({s.questionCount})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {domainSets.length > 0 && (
                <div>
                  <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Domain Banks</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {domainSets.map(s => (
                      <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer p-2 rounded-lg hover:bg-gray-50">
                        <input type="checkbox" checked={selectedSetIds.has(s.id)} onChange={() => toggleSet(s.id)} className="accent-indigo-600" />
                        <span className="text-gray-700 truncate">{s.title}</span>
                        <span className="text-gray-400 flex-shrink-0">({s.questionCount})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {selectedSetIds.size > 0 && (
                <div className={`mt-4 p-2.5 rounded-lg text-xs font-medium ${c.activeBg} ${c.label}`}>
                  Pool: {totalSelectedQ.toLocaleString()} questions from {selectedSetIds.size} set{selectedSetIds.size > 1 ? 's' : ''}
                </div>
              )}
            </section>

            <section className="bg-white rounded-xl border border-gray-200 p-5 mb-5 space-y-4">
              <h3 className="font-semibold text-gray-800 text-sm">Settings</h3>

              <div className="flex items-center gap-3">
                <label className="text-sm text-gray-700 w-36">Questions</label>
                <input type="number" min={1} max={Math.max(totalSelectedQ, 1)} value={questionCount}
                  onChange={e => setQuestionCount(Number(e.target.value))}
                  className="w-24 border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
                {selectedSetIds.size > 0 && questionCount > totalSelectedQ && (
                  <span className="text-xs text-amber-600 font-medium">Pool only has {totalSelectedQ}</span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <label className="text-sm text-gray-700 w-36">Mode</label>
                <div className="flex rounded-lg border border-gray-300 overflow-hidden text-sm">
                  {(['proctored', 'practice'] as ExamMode[]).map(m => (
                    <button key={m} onClick={() => setBuilderMode(m)}
                      className={`px-4 py-1.5 capitalize font-medium transition-colors ${
                        builderMode === m ? `${c.btn} text-white` : 'text-gray-600 hover:bg-gray-50 bg-white'
                      }`}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {builderMode === 'proctored' && (
                <div className="flex items-center gap-3">
                  <label className="text-sm text-gray-700 w-36">Timer (min)</label>
                  <input type="number" min={1} max={360} value={timerMinutes}
                    onChange={e => setTimerMinutes(Number(e.target.value))}
                    className="w-24 border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
                </div>
              )}

              <div className="space-y-2.5">
                <label className="flex items-center gap-3 text-sm cursor-pointer">
                  <input type="checkbox" checked={randomizeQ} onChange={e => setRandomizeQ(e.target.checked)} className="accent-indigo-600 w-4 h-4" />
                  <span className="text-gray-700">Randomise question order</span>
                </label>
                <label className="flex items-center gap-3 text-sm cursor-pointer">
                  <input type="checkbox" checked={randomizeO} onChange={e => setRandomizeO(e.target.checked)} className="accent-indigo-600 w-4 h-4" />
                  <span className="text-gray-700">Randomise option order (A/B/C/D)</span>
                </label>
              </div>
            </section>

            <button onClick={handleGenerateExam} disabled={selectedSetIds.size === 0 || generating}
              className={`w-full text-white font-bold py-3.5 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${c.btn}`}>
              {generating ? 'Creating Exam…'
                : selectedSetIds.size === 0 ? 'Select at least one set above'
                : `Generate ${Math.min(questionCount, totalSelectedQ)}Q ${builderMode} exam →`}
            </button>
          </div>

        ) : activeTab === 'study-path' ? (
          <StudyPathTab
            certColor={activeCert?.color ?? 'default'}
            attempts={certAttempts}
            sets={sets}
            onStartSet={startSingleSet}
            onOpenResources={() => setActiveTab('resources')}
            onRescan={handleRescan}
          />
        ) : (
          <PastAttemptsTab attempts={certAttempts} />
        )}
      </main>
    </div>
  )
}
