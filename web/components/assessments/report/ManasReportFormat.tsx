'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'

export interface ManasDomainInput {
  id: string
  title: string
  chapterName?: string
  clinicalRating: string
  statusTone: 'strength' | 'support' | 'steady'
  narrativeAnalysis: string
  indicators?: Array<{ label: string; value: string; context?: string }>
  realWorldImpact?: string
}

export interface ManasClinicalReportInput {
  generatedOn?: string
  instrument?: { name: string; version: string }
  summary?: string
  indices?: Array<{ name: string; value: string; detail: string; note: string }>
  questions?: string[]
  accommodations?: {
    classroom?: string[]
    examinations?: string[]
    executive?: string[]
    sensoryDiet?: string[]
  }
  cognitiveProfile?: {
    archetype: string
    tempoLabel: string
    staminaLabel: string
    executiveSummary: string
    keyStrengths: string[]
    supportOpportunities: string[]
    domains: ManasDomainInput[]
    parentInterpretation?: {
      assessmentFocus: string
      whatItReveals: string
      classroomImplications: string[]
      homeRecommendations: string[]
      discussionPrompts: string[]
    }
  }
}

interface ManasReportFormatProps {
  quest: 'adhd' | 'autism' | 'dyslexia'
  childName: string
  childAge?: number | null
  clinicalReport: ManasClinicalReportInput
  pointsCollected?: number
}

const QUEST_META: Record<'adhd' | 'autism' | 'dyslexia', { title: string; track: string; highlightsTime: string; therapies: string[] }> = {
  adhd: {
    title: 'Attention & Executive Regulation',
    track: 'Sunbird Valley Play Assessment',
    highlightsTime: '15–20 Minutes',
    therapies: [
      'Attention exercise & vigilance pacing drills',
      'Occupational therapy (sensory-motor regulation)',
      'Behavioural intervention & impulse pausing',
      'Executive function chunking strategies',
    ],
  },
  autism: {
    title: 'Social Communication & Sensory Processing',
    track: 'Lantern Garden Play Assessment',
    highlightsTime: '15–20 Minutes',
    therapies: [
      'Speech-language and social communication therapy',
      'Sensory integration & regulation supports',
      'Joint attention & emotion recognition coaching',
      'Occupational therapy for daily routine flexibility',
    ],
  },
  dyslexia: {
    title: 'Reading, Phonology & Working Memory',
    track: 'Whispering Library Play Assessment',
    highlightsTime: '15–20 Minutes',
    therapies: [
      'Structured multisensory phonics intervention',
      'Phonological rhyme & sound-blending training',
      'Visual-spatial letter orientation scaffolding',
      'Auditory-verbal working memory exercises',
    ],
  },
}

/** Derive an honest 0-100 index for a domain from its recorded indicators or clinical rating. */
function deriveDomainBarScore(domain: ManasDomainInput): number {
  for (const ind of domain.indicators || []) {
    const labelLower = ind.label.toLowerCase()
    const pctMatch = ind.value.match(/(\d{1,3})\s*%/)
    if (pctMatch) {
      const pct = Math.max(0, Math.min(100, Number(pctMatch[1])))
      // Invert error rates (omission/commission/error/drift) so higher bar = stronger skill
      if (/omission|commission|error|missed|impuls|drift/.test(labelLower)) {
        return Math.max(15, Math.min(95, 100 - pct))
      }
      return Math.max(15, Math.min(98, pct))
    }
    const spanMatch = ind.value.match(/^(\d+(?:\.\d+)?)\s*(?:items|units|sounds|stars)/i)
    if (spanMatch) {
      return Math.max(20, Math.min(95, Math.round((Number(spanMatch[1]) / 6) * 100)))
    }
  }
  if (domain.statusTone === 'strength') return 82
  if (domain.statusTone === 'steady') return 64
  return 44
}

/** Standardized Manas Learning Assessment Report matching Shreyansh's Report format across all gamified quests. */
export default function ManasReportFormat({
  quest,
  childName,
  childAge,
  clinicalReport,
  pointsCollected,
}: ManasReportFormatProps) {
  const [printOpen, setPrintOpen] = useState(false)
  const meta = QUEST_META[quest]
  const profile = clinicalReport.cognitiveProfile
  const dateLabel =
    clinicalReport.generatedOn ||
    new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })

  const domains = profile?.domains || []
  const barItems =
    domains.length > 0
      ? domains.map((d) => ({
          label: d.title,
          score: deriveDomainBarScore(d),
          rating: d.clinicalRating,
        }))
      : (clinicalReport.indices || []).slice(0, 6).map((idx) => {
          const m = idx.value.match(/(\d{1,3})\s*%/)
          return {
            label: idx.name,
            score: m ? Math.max(15, Math.min(95, Number(m[1]))) : 65,
            rating: idx.value,
          }
        })

  const weaknesses = profile?.supportOpportunities?.length
    ? profile.supportOpportunities
    : ['Guided practice in task transitions and sustained pacing']

  const strengths = profile?.keyStrengths?.length
    ? profile.keyStrengths
    : ['Engaged actively with structured digital activities']

  const recommendations = [
    ...meta.therapies,
    ...(clinicalReport.accommodations?.classroom?.slice(0, 2) || []),
    ...(clinicalReport.accommodations?.sensoryDiet?.slice(0, 2) || []),
  ].filter((v, i, arr) => arr.indexOf(v) === i)

  const reportBody = (isPrintMode: boolean) => (
    <div className={isPrintMode ? 'space-y-7 text-slate-900' : 'space-y-6 text-slate-900'}>
      {/* COVER HEADER BANNER */}
      <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-[#F4FAF6] via-white to-[#ECF7F1] p-6 sm:p-8 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white border border-emerald-300 px-3.5 py-1.5 shadow-2xs">
              <span className="h-3 w-3 rounded-full bg-[#15803D]" aria-hidden="true" />
              <span className="text-sm font-black tracking-wide text-[#166534]">M.A.N.A.S LEARNING</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              ASSESSMENT REPORT
            </h2>
            <p className="text-sm font-semibold text-emerald-800">{meta.title} · {meta.track}</p>
          </div>

          <div className="rounded-2xl bg-[#166534] text-white px-5 py-4 min-w-[220px] shadow-sm space-y-1">
            <p className="text-xl font-black tracking-tight">{childName}</p>
            <p className="text-sm font-medium text-emerald-100">
              Assessment: {quest.toUpperCase()} Screener
            </p>
            {childAge != null && childAge > 0 && (
              <p className="text-sm font-medium text-emerald-100">Age: {childAge} Years</p>
            )}
          </div>
        </div>

        <blockquote className="mt-5 rounded-2xl bg-white/90 border border-emerald-200 px-5 py-3.5 text-sm text-slate-700 italic">
          &ldquo;Everybody is a genius. But if you judge a fish by its ability to climb a tree, it will live its whole life believing that it is stupid.&rdquo;
          <span className="not-italic font-bold text-slate-900 ml-2">— Albert Einstein</span>
        </blockquote>
      </div>

      {/* PERFORMANCE HIGHLIGHTS & POINTS TO NOTE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <h3 className="text-xl font-black text-slate-900">
          {childName}&rsquo;s Performance Highlights
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">Test Date</span>
            <p className="text-base font-bold text-slate-900 mt-1">{dateLabel}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">Time Taken</span>
            <p className="text-base font-bold text-slate-900 mt-1">{meta.highlightsTime}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">Date of Report</span>
            <p className="text-base font-bold text-slate-900 mt-1">{dateLabel}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">Measured Indices</span>
            <p className="text-base font-bold text-slate-900 mt-1">
              {clinicalReport.indices?.length || barItems.length} Tasks{pointsCollected ? ` · ${pointsCollected} Stars` : ''}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <h4 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">Points to note</h4>
          <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 leading-relaxed">
            <li>This report is generated solely from the observed interactive session responses and parent observations submitted today.</li>
            <li>Each developmental domain below highlights observed strengths alongside support opportunities.</li>
            <li>Results reflect a single guided session and may improve or shift over time with targeted therapy and classroom accommodations.</li>
          </ul>
        </div>
      </div>

      {/* REPORT ANALYSIS & HIGHLIGHTED RESULT BOX */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <h3 className="text-xl font-black text-slate-900">Report Analysis</h3>

        <div className="space-y-3.5">
          {domains.length > 0 ? (
            domains.map((dom) => (
              <div key={dom.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
                <p className="text-base font-bold text-slate-900">
                  ➢ {dom.title}:{' '}
                  <span className="text-sm font-bold text-[#166534] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full ml-1">
                    {dom.clinicalRating}
                  </span>
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">{dom.narrativeAnalysis}</p>
                {dom.realWorldImpact && (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    <strong className="text-slate-800">Everyday impact:</strong> {dom.realWorldImpact}
                  </p>
                )}
              </div>
            ))
          ) : (
            (clinicalReport.indices || []).map((idx, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1">
                <p className="text-base font-bold text-slate-900">
                  ➢ {idx.name}: {idx.value}
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">{idx.detail} — {idx.note}</p>
              </div>
            ))
          )}
        </div>

        {/* Highlighted Result Box (matches Page 5 of Shreyansh's Report) */}
        <div className="rounded-2xl border-2 border-[#166534]/30 bg-[#ECFDF3] p-5 space-y-2">
          <h4 className="text-base font-black text-[#166534]">Result:</h4>
          <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
            {profile?.executiveSummary || clinicalReport.summary || 'Assessment metrics captured successfully for clinician and parent review.'}
          </p>
        </div>
      </div>

      {/* OVERALL RESULT: 0-100 DOMAIN SCORE BARS */}
      {barItems.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl font-black text-slate-900">Overall result</h3>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Scale: 0 to 100</span>
          </div>

          <div className="space-y-4">
            {barItems.map((item, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{item.label}</span>
                  <span className="text-sm font-extrabold text-[#166534]">{item.score}/100</span>
                </div>
                <div className="h-4 w-full rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      item.score >= 70 ? 'bg-emerald-600' : item.score >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${item.score}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs font-mono text-slate-500">
                  <span>0</span>
                  <span>25</span>
                  <span>50</span>
                  <span>75</span>
                  <span>100</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WEAKNESS · STRENGTHS · THERAPY RECOMMENDATION CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 space-y-2.5">
          <h3 className="text-base font-black text-rose-900">Weakness</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 leading-relaxed">
            {weaknesses.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-2.5">
          <h3 className="text-base font-black text-emerald-900">Strengths</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 leading-relaxed">
            {strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5 space-y-2.5">
          <h3 className="text-base font-black text-teal-900">Therapy recommendation</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 leading-relaxed">
            {recommendations.slice(0, 6).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* MANAS LEARNING CLOSING FOOTER */}
      <div className="rounded-2xl border border-emerald-200 bg-[#F4FAF6] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <h4 className="text-lg font-black text-[#166534]">Thank you for taking up the test!</h4>
          <p className="text-sm text-slate-700 leading-relaxed">
            We are glad to welcome you on board at MANAS Learning. Share or upload this report PDF inside the Clinical IEP Planner to build a customized 60-minute intervention plan.
          </p>
        </div>
        <div className="text-sm text-slate-700 space-y-0.5 font-medium">
          <p className="font-bold text-slate-900">Psychologist &amp; Clinical Team · Manas Learning</p>
          <p>manaslearning.com · +91 9585874799</p>
          <p>support@manaslearning.com</p>
        </div>
      </div>
    </div>
  )

  return (
    <section className="space-y-4 text-left" aria-label="Standardized Manas Assessment Report">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white px-5 py-3.5 shadow-xs">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            Standardized Manas Report Format
          </span>
          <p className="text-sm font-bold text-slate-900">
            Ready to save as PDF &amp; upload directly into the Clinical IEP Agent
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPrintOpen(true)}
            className="px-4 py-2 rounded-full bg-[#166534] text-white text-sm font-bold hover:bg-[#14532D] cursor-pointer shadow-xs"
          >
            🖨️ Print / Save Manas Report PDF
          </button>
          <Link
            href="/team/iep-planner"
            className="px-4 py-2 rounded-full border border-teal-300 bg-teal-50 text-teal-900 text-sm font-bold hover:bg-teal-100"
          >
            Open IEP Planner →
          </Link>
        </div>
      </div>

      {reportBody(false)}

      {printOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="manas-print-portal fixed inset-0 z-[9999] overflow-y-auto bg-slate-200 p-4 sm:p-8">
            <style>{`
              @media print {
                body > *:not(.manas-print-portal) { display: none !important; }
                .manas-print-portal { position: static !important; padding: 0 !important; background: #fff !important; }
                .manas-print-tools { display: none !important; }
                .manas-print-sheet { box-shadow: none !important; max-width: none !important; padding: 0 !important; }
                * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                @page { margin: 12mm; }
              }
            `}</style>
            <div className="manas-print-tools sticky top-0 z-10 mb-4 flex justify-center gap-3 rounded-2xl bg-white/95 p-3 shadow-md backdrop-blur">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-full bg-[#166534] text-white text-sm font-bold cursor-pointer"
              >
                Print / Save as PDF
              </button>
              <button
                type="button"
                onClick={() => setPrintOpen(false)}
                className="px-5 py-2.5 rounded-full border border-slate-300 bg-white text-slate-800 text-sm font-bold cursor-pointer"
              >
                Close Preview
              </button>
            </div>
            <article className="manas-print-sheet mx-auto max-w-4xl rounded-3xl bg-white p-6 sm:p-10 shadow-xl">
              {reportBody(true)}
            </article>
          </div>,
          document.body
        )}
    </section>
  )
}
