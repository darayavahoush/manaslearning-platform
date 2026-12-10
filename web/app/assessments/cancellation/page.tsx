'use client'
import React, { useState, useEffect, useRef, useMemo } from 'react'
import Link from 'next/link'
import { QuestStyles, Fireflies } from '../../../components/assessments/QuestFX'

export type CancellationMode = 'color' | 'letter' | 'number' | 'symbol'
export type GridDimension = 10 | 15 | 20

interface CellItem {
  id: number
  row: number
  col: number
  isTarget: boolean
  display: string
  colorClass: string
  cancelled: boolean
  tappedAtMs: number | null
}

interface TapLog {
  cellId: number
  row: number
  col: number
  isTarget: boolean
  ms: number
}

interface CancellationTelemetry {
  mode: CancellationMode
  gridSize: string
  totalCells: number
  targetCount: number
  hits: number
  omissions: number
  commissions: number
  accuracyPct: number
  durationSec: number
  itemsPerSecond: number
  scanningStrategy: 'Systematic Row-by-Row' | 'Systematic Column-by-Column' | 'Haphazard / Disorganized' | 'Mixed Hybrid'
  systematicRatePct: number
  leftHalfHits: number
  rightHalfHits: number
  hemispatialAsymmetry: string
}

export default function CancellationTaskPage() {
  const [mode, setMode] = useState<CancellationMode>('color')
  const [gridDim, setGridDim] = useState<GridDimension>(15)
  const [stage, setStage] = useState<'instructions' | 'playing' | 'report'>('instructions')

  const [grid, setGrid] = useState<CellItem[]>([])
  const [targetCount, setTargetCount] = useState(0)
  const [startTime, setStartTime] = useState<number | null>(null)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [telemetry, setTelemetry] = useState<CancellationTelemetry | null>(null)

  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const tapLogRef = useRef<TapLog[]>([])
  const isSpeakingRef = useRef(false)

  // Spoken voice guidance using Web Speech API
  const speakInstruction = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 0.92
      utterance.pitch = 1.05
      utterance.lang = 'en-IN'
      isSpeakingRef.current = true
      utterance.onend = () => { isSpeakingRef.current = false }
      utterance.onerror = () => { isSpeakingRef.current = false }
      window.speechSynthesis.speak(utterance)
    } catch {}
  }

  // Audio feedback chime / scratch
  const playSfx = (type: 'hit' | 'miss' | 'complete') => {
    if (typeof window === 'undefined') return
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const now = ctx.currentTime

      if (type === 'hit') {
        osc.type = 'sine'
        osc.frequency.setValueAtTime(523.25, now) // C5
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.08) // E5
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(0.15, now + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)
        osc.start(now)
        osc.stop(now + 0.22)
      } else if (type === 'miss') {
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(260, now)
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.15)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25)
        osc.start(now)
        osc.stop(now + 0.26)
      } else {
        // Fanfare chord
        [523.25, 659.25, 783.99].forEach((f, i) => {
          const o = ctx.createOscillator()
          const g = ctx.createGain()
          o.type = 'sine'
          o.frequency.value = f
          g.gain.setValueAtTime(0.0001, now + i * 0.08)
          g.gain.exponentialRampToValueAtTime(0.15, now + i * 0.08 + 0.04)
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8)
          o.connect(g)
          g.connect(ctx.destination)
          o.start(now + i * 0.08)
          o.stop(now + 0.85)
        })
        return
      }

      osc.connect(gain)
      gain.connect(ctx.destination)
    } catch {}
  }

  // Instruction text based on selected mode
  const instructionPrompt = useMemo(() => {
    switch (mode) {
      case 'color':
        return 'Find and cancel all the RED circles! Tap every red circle across the grid as quickly and carefully as you can.'
      case 'letter':
        return 'Find and cancel all the letter "A"s! Cross out every "A" just like scanning letters in a morning newspaper.'
      case 'number':
        return 'Find and cancel all the number "7"s! Ignore all other numbers and tap every 7.'
      case 'symbol':
        return 'Find and cancel all the golden STARS! Cross out every star while ignoring circles, diamonds, and triangles.'
    }
  }, [mode])

  // Initialize randomized grid based on mode and dimension
  const generateGrid = () => {
    const total = gridDim * gridDim
    const targetRatio = 0.2 // 20% targets
    const numTargets = Math.round(total * targetRatio)

    let items: Array<{ isTarget: boolean; display: string; colorClass: string }> = []

    if (mode === 'color') {
      const distractors = [
        { display: '●', colorClass: 'text-sky-500' },
        { display: '●', colorClass: 'text-emerald-500' },
        { display: '●', colorClass: 'text-amber-500' },
        { display: '●', colorClass: 'text-purple-500' },
      ]
      for (let i = 0; i < numTargets; i++) {
        items.push({ isTarget: true, display: '●', colorClass: 'text-rose-600' })
      }
      for (let i = 0; i < total - numTargets; i++) {
        const d = distractors[Math.floor(Math.random() * distractors.length)]
        items.push({ isTarget: false, display: d.display, colorClass: d.colorClass })
      }
    } else if (mode === 'letter') {
      const distractors = ['B', 'D', 'P', 'Q', 'O', 'C', 'R', 'E', 'H', 'M']
      for (let i = 0; i < numTargets; i++) {
        items.push({ isTarget: true, display: 'A', colorClass: 'text-slate-800' })
      }
      for (let i = 0; i < total - numTargets; i++) {
        const d = distractors[Math.floor(Math.random() * distractors.length)]
        items.push({ isTarget: false, display: d, colorClass: 'text-slate-700' })
      }
    } else if (mode === 'number') {
      const distractors = ['1', '4', '2', '8', '3', '5', '9', '6']
      for (let i = 0; i < numTargets; i++) {
        items.push({ isTarget: true, display: '7', colorClass: 'text-slate-800' })
      }
      for (let i = 0; i < total - numTargets; i++) {
        const d = distractors[Math.floor(Math.random() * distractors.length)]
        items.push({ isTarget: false, display: d, colorClass: 'text-slate-700' })
      }
    } else {
      // symbol
      const distractors = ['◆', '▲', '■', '●', '▼']
      for (let i = 0; i < numTargets; i++) {
        items.push({ isTarget: true, display: '★', colorClass: 'text-amber-500' })
      }
      for (let i = 0; i < total - numTargets; i++) {
        const d = distractors[Math.floor(Math.random() * distractors.length)]
        items.push({ isTarget: false, display: d, colorClass: 'text-slate-600' })
      }
    }

    // Shuffle items
    items.sort(() => Math.random() - 0.5)

    const cellList: CellItem[] = items.map((it, idx) => ({
      id: idx,
      row: Math.floor(idx / gridDim),
      col: idx % gridDim,
      isTarget: it.isTarget,
      display: it.display,
      colorClass: it.colorClass,
      cancelled: false,
      tappedAtMs: null,
    }))

    setGrid(cellList)
    setTargetCount(numTargets)
    tapLogRef.current = []
  }

  // Start the test
  const handleStart = () => {
    generateGrid()
    setStage('playing')
    setStartTime(Date.now())
    setElapsedSec(0)
    tapLogRef.current = []

    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setElapsedSec((prev) => prev + 1)
    }, 1000)

    speakInstruction(instructionPrompt)
  }

  // Cell Tap Handler
  const handleCellClick = (cell: CellItem) => {
    if (stage !== 'playing' || cell.cancelled) return
    const now = Date.now()
    const elapsed = startTime ? now - startTime : 0

    // Play feedback sound
    if (cell.isTarget) {
      playSfx('hit')
    } else {
      playSfx('miss')
    }

    tapLogRef.current.push({
      cellId: cell.id,
      row: cell.row,
      col: cell.col,
      isTarget: cell.isTarget,
      ms: elapsed,
    })

    setGrid((prev) =>
      prev.map((c) => (c.id === cell.id ? { ...c, cancelled: true, tappedAtMs: elapsed } : c))
    )
  }

  // Finish and compute neuropsychological telemetry
  const handleFinish = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    playSfx('complete')

    const totalDuration = elapsedSec || 1
    const hits = grid.filter((c) => c.isTarget && c.cancelled).length
    const commissions = grid.filter((c) => !c.isTarget && c.cancelled).length
    const omissions = targetCount - hits
    const accuracy = targetCount > 0 ? Math.round((hits / targetCount) * 100) : 0
    const itemsPerSec = Math.round(((grid.length) / totalDuration) * 10) / 10

    // Hemispatial field distribution (Left vs Right half of grid)
    const midCol = gridDim / 2
    const leftHits = grid.filter((c) => c.isTarget && c.cancelled && c.col < midCol).length
    const rightHits = grid.filter((c) => c.isTarget && c.cancelled && c.col >= midCol).length
    let hemispatialAsymmetry = 'Symmetrical bilateral visual scanning'
    if (Math.abs(leftHits - rightHits) >= 3) {
      hemispatialAsymmetry =
        leftHits > rightHits
          ? `Right hemispatial inattention (Left: ${leftHits} vs Right: ${rightHits})`
          : `Left hemispatial inattention (Left: ${leftHits} vs Right: ${rightHits})`
    }

    // Scanning Strategy Detection (Row-by-Row vs Column-by-Column vs Random)
    const logs = tapLogRef.current
    let rowSteps = 0
    let colSteps = 0
    let randomJumps = 0

    for (let i = 1; i < logs.length; i++) {
      const prev = logs[i - 1]
      const curr = logs[i]
      const dRow = Math.abs(curr.row - prev.row)
      const dCol = Math.abs(curr.col - prev.col)

      if (dRow <= 1 && dCol <= 4) {
        rowSteps++
      } else if (dCol <= 1 && dRow <= 4) {
        colSteps++
      } else {
        randomJumps++
      }
    }

    const totalTransitions = Math.max(1, logs.length - 1)
    const systematicRate = Math.round(((rowSteps + colSteps) / totalTransitions) * 100)

    let strategy: CancellationTelemetry['scanningStrategy'] = 'Haphazard / Disorganized'
    if (systematicRate >= 70) {
      strategy = rowSteps >= colSteps ? 'Systematic Row-by-Row' : 'Systematic Column-by-Column'
    } else if (systematicRate >= 45) {
      strategy = 'Mixed Hybrid'
    } else {
      strategy = 'Haphazard / Disorganized'
    }

    const res: CancellationTelemetry = {
      mode,
      gridSize: `${gridDim} × ${gridDim} (${gridDim * gridDim} items)`,
      totalCells: gridDim * gridDim,
      targetCount,
      hits,
      omissions,
      commissions,
      accuracyPct: accuracy,
      durationSec: totalDuration,
      itemsPerSecond: itemsPerSec,
      scanningStrategy: strategy,
      systematicRatePct: systematicRate,
      leftHalfHits: leftHits,
      rightHalfHits: rightHits,
      hemispatialAsymmetry,
    }

    setTelemetry(res)
    setStage('report')
    speakInstruction(
      `Activity complete! You found ${hits} out of ${targetCount} targets with a scanning accuracy of ${accuracy} percent in ${totalDuration} seconds.`
    )
  }

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  return (
    <div className="min-h-screen bg-[#FDF8EE] text-slate-800 antialiased font-sans flex flex-col justify-between selection:bg-amber-200">
      <QuestStyles />

      {/* Top Navigation */}
      <header className="border-b border-amber-200/60 bg-white/80 backdrop-blur-md sticky top-0 z-30 px-4 py-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/assessments/adhd"
              className="w-9 h-9 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-sm transition"
            >
              ←
            </Link>
            <div>
              <span className="text-xs font-mono font-bold tracking-wider uppercase text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full">
                ADHD Attention Battery · Mesulam &amp; D2 Paradigm
              </span>
              <h1 className="text-base sm:text-lg font-black text-slate-900">
                Visual Cancellation &amp; Scanning Task (20×20 Grid)
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/assessments/adhd"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-100 text-amber-900 hover:bg-amber-200 transition shadow-xs"
            >
              <span>★</span>
              <span>Back to Sunbird Valley ADHD Quest</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1 w-full">
        {/* STAGE 1: INSTRUCTIONS & PARAMETERS */}
        {stage === 'instructions' && (
          <div className="bg-white rounded-3xl border border-amber-200 p-6 sm:p-10 shadow-sm space-y-8 max-w-3xl mx-auto">
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                Neuropsychological Assessment Tool
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                Visual Search & Hemispatial Attention Matrix
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Based on the classic Mesulam Letter Cancellation, D2 Test of Attention, and clinical newspaper-scanning protocols. Measures selective visual focus, speed, omissions, and whether a child uses an organized (row-by-row) or haphazard scanning strategy.
              </p>
            </div>

            {/* Mode Selection */}
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                1. Select Cancellation Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: 'color', label: 'Color Grid', desc: 'Cancel All Reds', badge: '🔴 Color' },
                  { id: 'letter', label: 'Alphabet Grid', desc: 'Cancel All "A"s (Newspaper style)', badge: '🔤 Letters' },
                  { id: 'number', label: 'Number Grid', desc: 'Cancel All "7"s', badge: '🔢 Numbers' },
                  { id: 'symbol', label: 'Object Grid', desc: 'Cancel All Stars', badge: '⭐ Objects' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id as CancellationMode)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      mode === m.id
                        ? 'border-[#0F766E] bg-teal-50/70 ring-2 ring-[#0F766E]/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-bold block text-slate-900">{m.badge}</span>
                    <span className="text-xs text-slate-500 mt-1 block leading-snug">{m.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Grid Dimension Selection */}
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                2. Select Grid Density (Matrix Dimension)
              </label>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { dim: 10, label: '10 × 10 (100 items)', age: 'Age 4–6 (Early Learner)' },
                  { dim: 15, label: '15 × 15 (225 items)', age: 'Age 7–10 (Standard)' },
                  { dim: 20, label: '20 × 20 (400 items)', age: 'Age 11+ & Clinical Gold Std' },
                ].map((g) => (
                  <button
                    key={g.dim}
                    type="button"
                    onClick={() => setGridDim(g.dim as GridDimension)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      gridDim === g.dim
                        ? 'border-[#0F766E] bg-teal-50/70 ring-2 ring-[#0F766E]/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-900 block">{g.label}</span>
                    <span className="text-xs text-slate-500 block mt-0.5">{g.age}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Auditory Voice Notice */}
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🔊</span>
                <div>
                  <h4 className="text-xs font-bold text-amber-950">Auditory Instructions Enabled</h4>
                  <p className="text-xs text-amber-800">
                    The task speaks clear, patient instructions out loud so children don't rely solely on reading text.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakInstruction(instructionPrompt)}
                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-200 hover:bg-amber-300 text-amber-900 cursor-pointer shrink-0"
              >
                Listen Now
              </button>
            </div>

            {/* Launch Button */}
            <button
              type="button"
              onClick={handleStart}
              className="w-full py-4 rounded-2xl bg-[#0F766E] text-white font-black text-base hover:bg-[#0D5C58] shadow-md hover:shadow-lg transition cursor-pointer flex items-center justify-center gap-2"
            >
              <span>🚀</span>
              <span>Start Cancellation Task</span>
            </button>
          </div>
        )}

        {/* STAGE 2: ACTIVE PLAYING GRID */}
        {stage === 'playing' && (
          <div className="space-y-4">
            {/* Control Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-mono font-bold text-slate-500 uppercase">
                    Elapsed: {elapsedSec}s
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Target: <strong className="text-rose-600 font-bold">{mode === 'color' ? 'All RED Circles' : mode === 'letter' ? 'Letter "A"' : mode === 'number' ? 'Number "7"' : 'Stars ★'}</strong>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => speakInstruction(instructionPrompt)}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center gap-1.5"
                >
                  <span>🔊</span>
                  <span>Repeat Instructions</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 transition cursor-pointer shadow-sm"
                >
                  ✓ Finish Activity
                </button>
              </div>
            </div>

            {/* The 20x20 or NxN Interactive Grid */}
            <div className="bg-white rounded-3xl border border-amber-200 p-4 sm:p-6 shadow-md overflow-x-auto">
              <div
                className="grid gap-1 sm:gap-1.5 mx-auto select-none"
                style={{
                  gridTemplateColumns: `repeat(${gridDim}, minmax(0, 1fr))`,
                  maxWidth: gridDim === 10 ? '540px' : gridDim === 15 ? '720px' : '920px',
                }}
              >
                {grid.map((cell) => {
                  return (
                    <button
                      key={cell.id}
                      type="button"
                      onClick={() => handleCellClick(cell)}
                      disabled={cell.cancelled}
                      className={`relative aspect-square flex items-center justify-center rounded-lg sm:rounded-xl border text-sm sm:text-base font-bold transition-all cursor-pointer ${
                        cell.cancelled
                          ? cell.isTarget
                            ? 'bg-emerald-50 border-emerald-300 opacity-60'
                            : 'bg-rose-50 border-rose-300 opacity-60'
                          : 'bg-slate-50/60 border-slate-200 hover:bg-amber-50 hover:border-amber-300 active:scale-90'
                      }`}
                    >
                      <span className={`${cell.colorClass} select-none`}>{cell.display}</span>

                      {/* Strikethrough Slash Animation */}
                      {cell.cancelled && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <svg className="w-full h-full p-1" viewBox="0 0 40 40">
                            <line
                              x1="8"
                              y1="8"
                              x2="32"
                              y2="32"
                              stroke={cell.isTarget ? '#059669' : '#DC2626'}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                            />
                            {cell.isTarget && (
                              <circle cx="20" cy="20" r="14" stroke="#059669" strokeWidth="2" fill="none" opacity="0.4" />
                            )}
                          </svg>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3: CLINICAL TELEMETRY DOSSIER REPORT */}
        {stage === 'report' && telemetry && (
          <div className="bg-white rounded-3xl border border-[#CBD5E1] p-6 sm:p-10 shadow-lg space-y-8 max-w-4xl mx-auto">
            <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0F766E] bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
                  Mesulam Visual Cancellation Telemetry
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
                  Selective Visual Attention & Scanning Analysis
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Grid: {telemetry.gridSize} · Target: {mode.toUpperCase()} · Mode Duration: {telemetry.durationSec}s
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStart}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  Retry Test
                </button>
                <Link
                  href="/team/iep-planner"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[#0F766E] text-white hover:bg-[#0D5C58] cursor-pointer"
                >
                  Import to IEP Plan →
                </Link>
              </div>
            </div>

            {/* Metric Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Target Hit Rate
                </span>
                <span className="text-2xl font-black text-emerald-700 mt-1 block">
                  {telemetry.accuracyPct}%
                </span>
                <span className="text-xs text-slate-500">
                  {telemetry.hits} of {telemetry.targetCount} targets
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Search Speed
                </span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {telemetry.itemsPerSecond} <span className="text-sm font-medium">cells/s</span>
                </span>
                <span className="text-xs text-slate-500">
                  Completed in {telemetry.durationSec} seconds
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Omissions (Lapses)
                </span>
                <span className="text-2xl font-black text-amber-700 mt-1 block">
                  {telemetry.omissions}
                </span>
                <span className="text-xs text-slate-500">
                  Targets missed in visual field
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Commissions (Impulses)
                </span>
                <span className="text-2xl font-black text-rose-700 mt-1 block">
                  {telemetry.commissions}
                </span>
                <span className="text-xs text-slate-500">
                  Distractors incorrectly tapped
                </span>
              </div>
            </div>

            {/* Advanced Neurocognitive Analysis */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Card 1: Scanning Strategy */}
              <div className="p-5 rounded-2xl border border-teal-200 bg-teal-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>🧭</span>
                    <span>Visual Scanning Trajectory</span>
                  </h4>
                  <span className="text-xs font-bold text-teal-800 bg-teal-100 px-2.5 py-0.5 rounded-full">
                    {telemetry.scanningStrategy}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Systematic index: <strong>{telemetry.systematicRatePct}%</strong> of consecutive search transitions followed structured horizontal or vertical vectors.
                </p>
                <div className="p-3 rounded-xl bg-white border border-teal-100 text-xs text-slate-600">
                  <strong>Clinical Rationale:</strong> A systematic row-by-row or column-by-column visual trajectory reflects prefrontal executive organization. Haphazard or random scanning without an anchor pattern is a frequent indicator of visual inattention, executive disorganization, or ADHD.
                </div>
              </div>

              {/* Card 2: Hemispatial Field Balance */}
              <div className="p-5 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>👁️</span>
                    <span>Hemispatial Visual Field Symmetry</span>
                  </h4>
                  <span className="text-xs font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full">
                    {telemetry.leftHalfHits}L · {telemetry.rightHalfHits}R
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Observation: <strong>{telemetry.hemispatialAsymmetry}</strong>
                </p>
                <div className="p-3 rounded-xl bg-white border border-amber-100 text-xs text-slate-600">
                  <strong>Clinical Rationale:</strong> Significant asymmetry between left-half and right-half target identification assesses unilateral spatial neglect, hemifield attentional crowding, or visual-motor tracking bias across paper and screen tasks.
                </div>
              </div>
            </div>

            {/* Return to ADHD Testing Callout */}
            <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="text-sm font-bold">Part of the Sunbird Valley ADHD Testing Battery</h4>
                <p className="text-xs text-slate-300">
                  Continue to the full play-based ADHD attention, inhibition, and working-memory quest or run another grid mode.
                </p>
              </div>
              <Link
                href="/assessments/adhd"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-400 text-slate-950 hover:bg-amber-300 transition"
              >
                Continue to Sunbird Valley ADHD Quest →
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-amber-200/50 py-4 px-4 text-center text-xs text-slate-500">
        M.A.N.A.S Learning Clinical Platform · Mesulam & D2 Attention Cancellation Suite · Chennai & Bangalore Centers
      </footer>
    </div>
  )
}
