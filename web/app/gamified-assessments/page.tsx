/* gamified-assessments-hub */ /* eslint-disable @next/next/no-html-link-for-pages */
'use client'
import { useEffect, useRef, useState } from 'react'

interface Screener {
  id: string; title: string; price: string; duration: string; desc: string; badge: string
  link: string; cta: string; image: string | null; alt: string; from: string; to: string; color: string
  chips: string[]; isNew?: boolean; cat: string
  fit?: 'cover' | 'contain'
}

const CATS = ['All', 'Reading, writing & maths', 'Speech & language', 'Sensory & movement', 'Thinking & planning']

const SCREENERS: Screener[] = [
  { id: 'dyslexia', cat: 'Reading, writing & maths', title: 'The Whispering Library (Dyslexia Screener)', price: '₹299', duration: '20 mins', badge: 'Reading & Sounds', link: '/assessments/dyslexia', cta: 'Play Quest →', image: '/decor/itw/dyslexia-sticker.webp', alt: 'Dyslexia reading screener', from: '#E4EFE6', to: '#CFE2D6', color: '#9DC3AE', chips: ['Rhyme echoes', 'Letter moths', 'Echo steps'], isNew: true, desc: '100% audio and visual gameplay with Pip the Owl. Children listen to rhyming echoes, spot mirror moths, and tap singing stone rhythms. Zero text reading questions.' },
  { id: 'dyscalculia', cat: 'Reading, writing & maths', title: 'Dyscalculia Math & Number Sense Game', price: 'Coming soon', duration: 'In development', badge: 'Numbers & Maths', link: '/consult', cta: 'Talk to us →', image: '/decor/itw/dyscalculia-sticker.webp', alt: 'Dyscalculia math screener', from: '#E0EFEC', to: '#C9E1DC', color: '#9CCBC3', chips: ['Quick counting', 'Number line'], desc: 'Interactive subitizing and mental number line calibration games in development.' },
  { id: 'dysgraphia', cat: 'Reading, writing & maths', title: 'Dysgraphia & Fine Motor Stamina Game', price: 'Coming soon', duration: 'In development', badge: 'Motor & Writing', link: '/consult', cta: 'Talk to us →', image: '/decor/itw/dysgraphia-sticker.webp', alt: 'Dysgraphia fine motor screener', from: '#F7E9DC', to: '#EFD3BC', color: '#E3AE8A', chips: ['Tracing paths', 'Pencil grip rhythm'], desc: 'Playful stylus and finger-tracing stamina games in development.' },
  { id: 'speech', cat: 'Speech & language', title: 'Speech & Language Articulation Game', price: 'Coming soon', duration: 'In development', badge: 'Speech & Language', link: '/consult', cta: 'Talk to us →', image: '/decor/itw/speech-sticker.webp', alt: 'Speech and language articulation', fit: 'contain', from: '#F7E4E3', to: '#EFCDD0', color: '#E2A5AC', chips: ['Phoneme listening', 'Sound matching'], desc: 'Speech sound exploration and auditory discrimination games in development.' },
  { id: 'spd', cat: 'Sensory & movement', title: 'Sensory Processing Haven (SPD Profile)', price: 'Coming soon', duration: 'In development', badge: 'Sensory Comfort', link: '/consult', cta: 'Talk to us →', image: '/decor/itw/itw-autism-sticker.webp', alt: 'Sensory processing profile', from: '#E5ECF5', to: '#CFDCEC', color: '#A5BEDD', chips: ['Sound comfort', 'Light calibration'], desc: 'Child-directed sensory regulation sliders and audio-visual comfort tools.' },
  { id: 'nvld', cat: 'Thinking & planning', title: 'Non-Verbal Learning (NVLD) Spatial Puzzles', price: 'Coming soon', duration: 'In development', badge: 'Spatial & Social', link: '/consult', cta: 'Talk to us →', image: '/decor/itw/auditory-sticker.webp', alt: 'Non-verbal learning screener', from: '#ECE8F4', to: '#DAD2EA', color: '#BDB0DC', chips: ['Spatial rotations', 'Visual patterns'], desc: 'Visual-spatial rotation puzzles and non-verbal pattern games in development.' },
  { id: 'dcd', cat: 'Sensory & movement', title: 'Developmental Coordination (DCD / Dyspraxia)', price: 'Coming soon', duration: 'In development', badge: 'Motor Planning', link: '/consult', cta: 'Talk to us →', image: null, alt: 'Developmental coordination', from: '#F7EED8', to: '#EFDDB4', color: '#E6C07F', chips: ['Motor sequencing', 'Bimanual rhythm'], desc: 'Motor planning and visual-motor coordination rhythm games in development.' },
  { id: 'executive', cat: 'Thinking & planning', title: 'Executive Function & Memory Matrix', price: 'Coming soon', duration: 'In development', badge: 'Planning & Memory', link: '/consult', cta: 'Talk to us →', image: '/decor/itw/executive-sticker.webp', alt: 'Executive functioning and memory', from: '#E8F0E2', to: '#D4E4CB', color: '#A9C9A0', chips: ['Rule shifting', 'Working memory'], desc: 'Card sorting, rule flexibility, and backwards sequence memory challenges.' },
]

const QUESTS = [
  {
    id: 'adhd',
    kicker: 'Attention & Executive Focus Screener',
    title: 'Sunbird Valley ADHD Screener',
    img: '/quests/adhd/welcome.webp',
    alt: 'Sunbird Valley ADHD screener',
    glow: '#E3B873',
    accent: '#7E5320',
    btn: 'linear-gradient(90deg,#F2DDB0,#E8C98A)',
    href: '/assessments/adhd',
    cta: 'Start ADHD Screener Quest →',
    secondaryHref: '/assessments/cancellation',
    secondaryCta: '20×20 Cancellation Task →',
    tagline: 'Measures sustained vigilance over time, selective distractor resistance, visual scanning (20×20 cancellation), spatial memory span, and motor patience. Reveals how your child sustains attention during schoolwork and filters classroom distractions.',
    adventures: [
      {icon: '🎯', label: 'Vigilance (CPT-3)', desc: 'Sustained visual focus'},
      {icon: '🧭', label: 'Inhibition (Flanker)', desc: 'Distractor filtering'},
      {icon: '✨', label: 'Working Memory (Corsi)', desc: 'Spatial recall span'},
      {icon: '⏱️', label: 'Motor Delay', desc: 'Impulse patience'},
      {icon: '🔎', label: '20×20 Cancellation', desc: 'Visual scanning & omissions'},
    ],
  },
  {
    id: 'autism',
    kicker: 'Social & Sensory Comfort Screener',
    title: 'The Lantern Garden Autism Screener',
    img: '/quests/autism/welcome.webp',
    alt: 'The Lantern Garden autism screener',
    glow: '#8DBFB3',
    accent: '#34665D',
    btn: 'linear-gradient(90deg,#C4E0D6,#A8D0C3)',
    href: '/assessments/autism',
    cta: 'Start Autism Screener Quest →',
    tagline: 'Evaluates non-verbal social gaze orienting, facial emotion recognition, sound & light sensory comfort thresholds, and cognitive rule-switching flexibility. Helps parents understand social reciprocity and sensory sensitivities.',
    adventures: [
      {icon: '👀', label: 'Joint Attention', desc: 'Social gaze tracking'},
      {icon: '😊', label: 'Affect Recognition', desc: 'Emotion expression cues'},
      {icon: '🎧', label: 'Sensory Thresholds', desc: 'Light & sound comfort'},
      {icon: '🔄', label: 'Set-Shifting (DCCS)', desc: 'Cognitive flexibility'},
    ],
  },
  {
    id: 'dyslexia',
    kicker: 'Reading & Phonology Screener',
    title: 'The Whispering Library Dyslexia Screener',
    img: '/quests/dyslexia/welcome.webp',
    alt: 'The Whispering Library dyslexia screener',
    glow: '#9DC3AE',
    accent: '#2D5E4A',
    btn: 'linear-gradient(90deg,#C8E6D5,#A5D6BC)',
    href: '/assessments/dyslexia',
    cta: 'Start Dyslexia Screener Quest →',
    tagline: 'Assesses phonological rhyme detection, initial sound segmentation, letter mirror-reversal (b/d/p/q orientation), and auditory sequence working memory. Pinpoints exact reading readiness and early phonics support needs.',
    adventures: [
      {icon: '👂', label: 'Rhyme Awareness', desc: 'Auditory sound matching'},
      {icon: '🔤', label: 'Initial Phonemes', desc: 'Sound segmentation'},
      {icon: '🦋', label: 'Mirror Letters', desc: 'b/d/p/q orientation'},
      {icon: '📚', label: 'Syllable Memory', desc: 'Phonological working span'},
    ],
  },
]

function Tilt({ children, className = '', style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const move = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el || e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    el.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateY(-4px)`
  }
  return <div ref={ref} style={style} className={`hb-tilt ${className}`} onPointerMove={move} onPointerLeave={() => { if (ref.current) ref.current.style.transform = '' }}>{children}</div>
}

function PlateArt({ color, alt }: { color: string; alt: string }) {
  return (
    <svg role="img" aria-label={alt} viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
      <defs>
        <filter id="hb-wc" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="14" />
          <feGaussianBlur stdDeviation=".8" />
        </filter>
      </defs>
      <g filter="url(#hb-wc)" opacity=".92">
        <path d="M-10 305 C90 245 150 335 250 275 S380 235 420 255 L420 420 L-10 420Z" fill="#CFE0D0" />
        <path d="M-10 340 C110 300 190 370 290 325 S390 300 420 315 L420 420 L-10 420Z" fill="#B9D2BE" opacity=".8" />
        <ellipse cx="95" cy="292" rx="52" ry="24" fill={color} />
        <ellipse cx="205" cy="246" rx="46" ry="21" fill="#E2B3B0" />
        <ellipse cx="300" cy="196" rx="40" ry="18" fill="#A5BEDD" />
        <ellipse cx="338" cy="138" rx="30" ry="14" fill="#E6C07F" />
        <path d="M95 262 C120 215 170 230 205 224 M205 226 C240 190 280 205 300 178 M300 178 C312 160 326 156 338 124" stroke="#8A7F6E" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" fill="none" opacity=".55" />
        <path d="M338 84 l8 18 19 2 -14 13 4 19 -17 -10 -17 10 4 -19 -14 -13 19 -2z" fill="#E6C07F" />
      </g>
    </svg>
  )
}

const Trail = () => (
  <div className="hb-trail" aria-hidden="true">
    {[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} style={{ animationDelay: `${i * 0.35}s` }} />)}
  </div>
)

export default function GamifiedAssessmentsPage() {
  const root = useRef<HTMLElement>(null)
  const [cat, setCat] = useState('All')
  const shown = SCREENERS.filter((s) => cat === 'All' || s.cat === cat)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.classList.add('hb-js')
    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-reveal]'))
    if (calm) { items.forEach((n) => n.classList.add('hb-in')); return }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('hb-in'); io.unobserve(e.target) } }), { threshold: 0.12 })
    items.forEach((n) => io.observe(n))
    let raf = 0
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => el.style.setProperty('--sy', String(Math.min(window.scrollY, 900)))) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])

  return (
    <main ref={root} data-no-listen="true" className="relative min-h-screen hb-paper isolate bg-gradient-to-b from-[#F8F1E2] via-[#FBF6EA] to-[#F3EBDA] font-poppins text-[#2F2A24] overflow-hidden">
      <style>{CSS}</style>

      {/* HERO: two quest worlds meeting at dusk, lit by lanterns */}
      <section className="hb-hero relative isolate overflow-hidden text-[#FFF8EA]" style={{ minHeight: 600 }}>
        <div className="absolute inset-0 -z-10 bg-[#121C28]" />
        <img src="/decor/itw/quest-sky-citadel-banner.webp" alt="" className="hb-par hb-maskL absolute inset-y-0 left-0 -z-10 h-[115%] w-[62%] object-cover" style={{ ['--k' as string]: 0.16, filter: 'saturate(1.08) brightness(.92) contrast(1.06)' }} />
        <img src="/decor/itw/quest-lumina-groves-banner.webp" alt="" className="hb-par hb-maskR absolute inset-y-0 right-0 -z-10 h-[115%] w-[62%] object-cover" style={{ ['--k' as string]: 0.1, filter: 'saturate(1.08) brightness(.92) contrast(1.06)' }} />
        <div className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(180deg,rgba(14,22,36,.72) 0%,rgba(20,34,48,.34) 42%,rgba(14,22,34,.78) 100%)' }} />
        <div className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(ellipse 62% 56% at 50% 46%,rgba(12,20,32,.66) 0%,rgba(12,20,32,.28) 58%,rgba(12,20,32,0) 100%)' }} />
        <div className="hb-glow absolute inset-0 -z-10" aria-hidden="true" />
        <div className="hb-rays -z-10" aria-hidden="true" />
        <span className="hb-lantern -z-10" style={{ left: -50, top: '16%' }} aria-hidden="true" />
        <span className="hb-lantern -z-10" style={{ right: -40, top: '36%', animationDelay: '1.8s' }} aria-hidden="true" />
        <div className="absolute inset-0 -z-10" aria-hidden="true">
          {Array.from({ length: 26 }).map((_, i) => (
            <span key={i} className="hb-star" style={{ left: `${(i * 41 + 7) % 100}%`, top: `${(i * 29 + 5) % 46}%`, width: 2 + (i % 3), height: 2 + (i % 3), animationDelay: `${(i % 9) * 0.45}s`, animationDuration: `${3 + (i % 4)}s` }} />
          ))}
        </div>
        <div className="hb-flies absolute inset-0 -z-10" aria-hidden="true">
          {Array.from({ length: 24 }).map((_, i) => (
            <span key={i} className="hb-fly" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 90}%`, animationDelay: `${(i % 7) * 0.7}s`, animationDuration: `${5 + (i % 5)}s` }} />
          ))}
        </div>

        <div className="relative mx-auto max-w-4xl px-4 pt-14 pb-32 text-center">
          <div className="hb-pill inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider">
            <span>🎮 100% Game-Based</span>
            <span>•</span>
            <span>Zero Reading Questions</span>
            <span>•</span>
            <span>Ages 4–12</span>
          </div>
          <h1 className="font-patrick mt-5 text-4xl sm:text-5xl md:text-7xl leading-tight text-white" style={{ textShadow: '0 0 30px rgba(255,214,130,.5), 0 2px 18px rgba(8,14,24,.6)' }}>
            Step Into a Quest.<br /><span className="hb-shimmer inline-block">Understand Your Child Through Play.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base sm:text-lg text-[#F4ECDD]" style={{ textShadow: '0 1px 14px rgba(8,14,24,.85)' }}>
            Child-friendly fantasy adventures that evaluate attention, social engagement, sensory regulation, and phonological processing through pure gameplay — without any complicated multiple-choice tests.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href="#quests" className="hb-btn-gold">Choose a quest</a>
            <a href="/assessments/dyslexia" className="hb-btn-glass">The Whispering Library (reading quest)</a>
            <a href="/assessments" className="hb-btn-ghost">All clinical assessments (20+ tests) →</a>
          </div>
          <div className="mt-8 flex items-center justify-center gap-3">
            <img src="/decor/milo-owl.webp" alt="" aria-hidden="true" className="hb-owl h-16 w-16" />
            <p className="hb-bubble hb-bubble-l">Hoot! Pick a quest and I will guide you.</p>
          </div>
        </div>
        <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50 C240 100 480 0 720 40 C960 80 1200 10 1440 50 L1440 90 L0 90Z" fill="#F8F1E2" /></svg>
      </section>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* FLAGSHIP QUESTS */}
        <section id="quests" className="pt-10 pb-6 scroll-mt-20">
          <div data-reveal className="hb-rv mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#8F5A2C]">Interactive Pediatric Adventures</div>
              <h2 className="font-patrick text-3xl sm:text-5xl text-[#2F2A24]">Pick Your Game Quest</h2>
            </div>
            <span className="self-start rounded-full bg-[#D9A66B]/15 border border-[#D9A66B]/40 px-3.5 py-1 text-xs font-bold text-[#8A5526]">Pure Visual & Tactile Play • Zero Text Dilemmas</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {QUESTS.map((q, i) => (
              <div key={q.id} data-reveal className="hb-rv" style={{ transitionDelay: `${i * 120}ms` }}>
                <Tilt className="group relative overflow-hidden rounded-3xl bg-[#FFFCF6] shadow-xl h-full flex flex-col" style={{ boxShadow: `0 18px 44px -24px ${q.glow}aa`, border: `1.5px solid ${q.glow}77` }}>
                  <div className="relative h-64 overflow-hidden">
                    <img src={q.img} alt={q.alt} loading="lazy" style={{ filter: 'saturate(.66) brightness(1.05)' }} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#2B2620]/75 via-[#2B2620]/15 to-transparent" />
                    <span className="absolute top-3 right-3 rounded-full bg-[#2B2620]/45 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white border border-white/30 backdrop-blur">Pure Games • Ages 4–12</span>
                    <div className="absolute bottom-0 p-6">
                      <span className="rounded-full bg-[#2B2620]/45 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">{q.kicker}</span>
                      <h3 className="font-patrick mt-1 text-3xl font-bold text-white">{q.title}</h3>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-7">
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold" style={{ background: `${q.glow}25`, color: q.accent }}>
                          <span>🎮</span> 100% Whimsical Play for Kids
                        </span>
                        <span className="text-xs font-bold text-[#6F665A]">
                          Clinical Dossier for Parents
                        </span>
                      </div>

                      {/* 4 Clinical Measure Badges */}
                      <div className="my-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.adventures.map((adv) => (
                          <div
                            key={adv.label}
                            className="flex flex-col justify-center rounded-xl border px-3 py-2 text-left transition-all shadow-sm"
                            style={{
                              background: '#FFFDF9',
                              borderColor: `${q.glow}66`,
                              color: '#2D2821',
                            }}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <span className="text-sm shrink-0">{adv.icon}</span>
                              <span className="leading-tight">{adv.label}</span>
                            </div>
                            <span className="mt-0.5 text-xs text-[#6F665A] font-medium leading-tight pl-5">
                              {adv.desc}
                            </span>
                          </div>
                        ))}
                      </div>

                      <p className="text-xs sm:text-sm font-medium leading-relaxed text-[#5A5247]">{q.tagline}</p>
                    </div>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFE7D6] pt-5">
                      <div><span className="text-2xl font-bold text-[#2F2A24]">₹799</span><span className="ml-2 text-xs text-[#6F665A]">/ $15 USD (Interactive quest & clinical report)</span></div>
                      <div className="flex flex-wrap items-center gap-3">
                        {'secondaryHref' in q && q.secondaryHref && (
                          <a href={q.secondaryHref} className="min-h-[44px] inline-flex items-center rounded-full border border-[#D4A373]/70 bg-[#FFFDF8] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#7E5320] shadow-xs transition hover:bg-[#FEF3C7]">
                            {q.secondaryCta}
                          </a>
                        )}
                        <a href={q.href} className="min-h-[44px] inline-flex items-center rounded-full px-7 py-3 text-sm font-bold text-[#33302B] shadow-md transition-transform hover:scale-105" style={{ background: q.btn, border: `1px solid ${q.glow}88` }}>
                          {q.cta}
                        </a>
                      </div>
                    </div>
                  </div>
                </Tilt>
              </div>
            ))}
          </div>
        </section>

        <Trail />

        {/* WHY PLAY */}
        <section data-reveal className="hb-rv my-14 rounded-3xl border border-[#E6D8B8] bg-gradient-to-b from-[#F4E8CE]/70 to-[#FBF5E8]/80 p-8 md:p-12 shadow-sm">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="font-patrick mb-3 text-3xl sm:text-4xl text-[#6B4E2E]">Why Pure Game-Based Assessments?</h2>
            <p className="text-sm leading-relaxed text-[#7C6246]">Young children struggle with abstract paragraph dilemmas and stressful reading quizzes. By wrapping validated cognitive batteries into whimsical, audio-tactile games, children play naturally while clinicians observe true behavioral milestones.</p>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFCF6] p-6 shadow-sm">
              <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#A5564D]"><span className="font-mono text-sm">✕</span> Why questionnaires fail young kids</h3>
              <ul className="list-inside list-disc space-y-2.5 text-xs leading-relaxed text-[#6F665A]">
                <li>Long reading vignettes overwhelm emerging readers and cause test anxiety.</li>
                <li>Self-report questions demand metacognitive self-awareness that ages 4–9 haven&apos;t developed yet.</li>
                <li>Children tap random options simply to finish text-heavy forms quickly.</li>
                <li>Clinical questionnaires reflect parent recall bias rather than direct child reaction time.</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-[#8DBFA9]/60 bg-[#FFFCF6] p-6 shadow-sm">
              <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#3F7F68]"><span className="font-mono text-sm">✓</span> What game telemetry captures</h3>
              <ul className="list-inside list-disc space-y-2.5 text-xs leading-relaxed text-[#3A342B]">
                <li>Millisecond reaction times, omissions, commissions, and motor delay inhibition (CPT-3).</li>
                <li>Real-time visual gaze orientation and non-verbal emotion expression matching.</li>
                <li>Child-directed sensory regulation thresholds for ambient illumination and audio frequencies (SPM-2).</li>
                <li>Objective Wisconsin card sorting set-shifting cognitive flexibility across changing rules.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* DIRECTORY */}
        <section id="screeners" className="mb-20 scroll-mt-20">
          <div data-reveal className="hb-rv mb-6 text-center sm:text-left">
            <div className="text-xs font-bold uppercase tracking-wider text-[#36705C]">Screening Activity Directory</div>
            <h2 className="font-patrick mt-1 text-3xl sm:text-5xl text-[#2F2A24]">Targeted Developmental Screeners</h2>
            <p className="mt-1 max-w-2xl text-sm text-[#6F665A]">Explore play activities for speech, motor planning, maths, sensory comfort and reading.</p>
          </div>

          <div role="group" aria-label="Filter activities" className="mb-2 flex flex-wrap justify-center gap-2 sm:justify-start">
            {CATS.map((c) => (
              <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className="hb-fbtn" style={{ minHeight: 44 }}>{c}</button>
            ))}
          </div>
          <p className="mb-6 text-center text-xs text-[#6F665A] sm:text-left" aria-live="polite">Showing {shown.length} of {SCREENERS.length} activities</p>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {shown.map((s) => (
              <Tilt key={s.id} className="hb-pop group flex h-full flex-col overflow-hidden rounded-3xl border border-[#E6DCC6] bg-[#FFFCF6] shadow-sm hover:shadow-[0_18px_40px_-24px_rgba(110,90,60,.4)]">
                <div className="hb-plate relative aspect-square w-full overflow-hidden" style={{ background: `radial-gradient(ellipse at 22% 20%, ${s.from} 0%, transparent 68%), radial-gradient(ellipse at 80% 85%, ${s.to} 0%, transparent 62%), #FFFCF5` }}>
                  {s.image ? (
                    <img src={s.image} alt={s.alt} loading="lazy" className={`hb-art absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-[1.03] ${s.fit === 'contain' ? 'object-contain hb-feather' : 'object-cover'}`} />
                  ) : (
                    <PlateArt color={s.color} alt={s.alt} />
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5" style={{ background: 'linear-gradient(to top,#FFFCF6,rgba(255,252,246,0))' }} />
                  {s.isNew && <span className="absolute left-3 top-3 rounded-full bg-[#F0D9A0] px-2.5 py-0.5 text-xs font-bold uppercase text-[#5B4413]">New quest</span>}
                </div>
                <div className="flex flex-1 flex-col p-5 pt-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#4A4238]" style={{ background: `${s.color}66` }}>{s.badge}</span>
                    <span className="text-sm font-bold text-[#3F6F5C]">{s.price}</span>
                  </div>
                  <h3 className="font-patrick mb-2 text-xl leading-snug text-[#2F2A24]">{s.title}</h3>
                  <p className="mb-4 text-xs leading-relaxed text-[#6F665A]">{s.desc}</p>
                  <div className="mb-4 flex flex-wrap gap-1.5">{s.chips.map((c) => <span key={c} className="rounded-md bg-[#EFE7D6] px-2 py-0.5 text-xs font-semibold text-[#5A5247]">{c}</span>)}</div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-2.5 border-t border-[#EFE7D6] pt-3">
                    <span className="whitespace-nowrap text-xs font-medium text-[#6F665A]">⏳ {s.duration}</span>
                    <a href={s.link} className="ml-auto inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold text-[#33302B] transition-transform hover:scale-105" style={{ background: s.color }}>{s.cta}</a>
                  </div>
                </div>
              </Tilt>
            ))}
          </div>
        </section>

        {/* CLINICAL DIRECTORY CALLOUT BANNER */}
        <section data-reveal className="hb-rv mb-16 flex flex-col items-center justify-between gap-6 rounded-3xl border border-[#D8C7A5] bg-gradient-to-r from-[#F7EED8] via-[#F4E6C5] to-[#EBDCB0] p-8 text-center text-[#3B2D12] shadow-sm md:flex-row md:p-12 md:text-left">
          <div className="max-w-xl">
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-[#8A5526]">Original Diagnostic Catalog</div>
            <h3 className="font-patrick mb-2 text-3xl sm:text-4xl">Looking for Full Clinical Paid Assessments?</h3>
            <p className="text-sm leading-relaxed text-[#5A4623]">We offer our complete clinical directory with 20+ comprehensive diagnostic assessments — Academic Skills, GDD, Anxiety, EFD, APD, Speech, and formal standardized questionnaires.</p>
          </div>
          <a href="/assessments" className="min-h-[44px] inline-flex shrink-0 items-center rounded-full border border-[#C9A368] bg-[#3B2D12] px-8 py-3.5 text-sm font-bold text-white shadow-md transition-transform hover:scale-105">View Full Clinical Directory (20+ Assessments) →</a>
        </section>

        {/* CONSULTATION BANNER */}
        <section data-reveal className="hb-rv mb-16 flex flex-col items-center justify-between gap-6 rounded-3xl border border-[#C9DAC8] bg-gradient-to-r from-[#CFE0D0] via-[#DAE7D5] to-[#E7EDD4] p-8 text-center text-[#2F3B33] shadow-sm md:flex-row md:p-12 md:text-left">
          <div className="max-w-xl">
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-[#42604B]">Expert Pediatric Support</div>
            <h3 className="font-patrick mb-2 text-3xl sm:text-4xl">Talk Through What You Noticed With Our Specialists</h3>
            <p className="text-sm leading-relaxed text-[#46544A]">Every completed quest gives you a plain-language summary. Book a 1-on-1 consultation with Manasi Valluri and our clinical team to talk through what you noticed and what to try next.</p>
          </div>
          <a href="/consult" className="min-h-[44px] inline-flex shrink-0 items-center rounded-full border border-[#B9CFBB] bg-[#FFFCF5] px-8 py-3.5 text-sm font-bold text-[#3F6F5C] shadow-sm transition-transform hover:scale-105">Book Free Discovery Consultation →</a>
        </section>
      </div>
    </main>
  )
}

const CSS = `
.hb-maskL{-webkit-mask-image:linear-gradient(to right,#000 50%,transparent);mask-image:linear-gradient(to right,#000 50%,transparent)}
.hb-maskR{-webkit-mask-image:linear-gradient(to left,#000 50%,transparent);mask-image:linear-gradient(to left,#000 50%,transparent)}
.hb-par{transform:translate3d(0,calc(var(--sy,0)*var(--k,.1)*1px),0)}
.hb-fly{position:absolute;width:7px;height:7px;border-radius:50%;background:#E9C9A0;box-shadow:0 0 14px 6px #E9C9A066;filter:blur(1px);animation:hb-drift 6s ease-in-out infinite;opacity:.7}
.hb-fly:nth-child(3n){background:#E2B3B0;box-shadow:0 0 14px 6px #E2B3B055}
.hb-fly:nth-child(3n+1){background:#B9D2BE;box-shadow:0 0 14px 6px #B9D2BE55}
@keyframes hb-drift{0%,100%{transform:translate(0,0);opacity:.2}50%{transform:translate(14px,-22px);opacity:.95}}
.hb-owl{animation:hb-bob 3.2s ease-in-out infinite;filter:saturate(.8)}
@keyframes hb-bob{50%{transform:translateY(-8px)}}
.hb-js .hb-rv:not(.hb-in){opacity:0;transform:translateY(26px)}
.hb-rv{transition:opacity .7s ease,transform .7s ease}
.hb-tilt{transition:transform .25s ease,box-shadow .25s ease;will-change:transform}
.hb-trail{display:flex;justify-content:center;gap:18px;padding:18px 0}
.hb-trail span{width:13px;height:13px;border-radius:50%;background:#E6C98F;filter:blur(.6px);animation:hb-glow 2.6s ease-in-out infinite}
.hb-trail span:nth-child(3n){background:#E2B3B0}
.hb-trail span:nth-child(3n+1){background:#B9D2BE}
@keyframes hb-glow{0%,100%{opacity:.3;box-shadow:none}50%{opacity:.85;box-shadow:0 0 16px 6px #E6C98F66}}
.hb-orb{position:absolute;width:170px;height:170px;border-radius:50%;opacity:.4;filter:blur(28px);mix-blend-mode:multiply}
.hb-art{filter:saturate(.88) contrast(.97)}
.hb-feather{-webkit-mask-image:linear-gradient(to right,transparent,#000 10%,#000 90%,transparent),linear-gradient(to bottom,transparent,#000 10%,#000 90%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(to right,transparent,#000 10%,#000 90%,transparent),linear-gradient(to bottom,transparent,#000 10%,#000 90%,transparent);mask-composite:intersect}
.hb-plate{box-shadow:inset 0 0 0 1px rgba(110,90,60,.08)}
.hb-fbtn{border:1.5px solid #D9CDB4;background:#FFFCF5;color:#3A342B;border-radius:999px;padding:6px 16px;font-size:13px;font-weight:600;cursor:pointer;transition:background .15s}
.hb-fbtn:hover{background:#F4ECDC}
.hb-fbtn[aria-pressed=true]{background:#EFD7A0;border-color:#D9B877}
.hb-pop{animation:hb-popin .4s ease backwards}
@keyframes hb-popin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.hb-paper::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(ellipse 42% 28% at 12% 22%,rgba(226,179,176,.22),transparent 70%),radial-gradient(ellipse 40% 30% at 88% 38%,rgba(165,190,221,.2),transparent 70%),radial-gradient(ellipse 45% 26% at 20% 70%,rgba(185,210,190,.22),transparent 70%),radial-gradient(ellipse 40% 28% at 85% 88%,rgba(230,201,143,.22),transparent 70%)}
.hb-paper::after{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.5;mix-blend-mode:multiply;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .45 0 0 0 0 .38 0 0 0 0 .3 0 0 0 .14 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
a:focus-visible,button:focus-visible{outline:3px solid #2F2A24;outline-offset:3px}
.hb-hero a:focus-visible{outline-color:#FFE6A8}
.hb-glow{background:radial-gradient(ellipse 46% 38% at 50% 40%,rgba(255,204,120,.30),rgba(255,204,120,0) 70%);animation:hb-breathe 7s ease-in-out infinite;pointer-events:none}
@keyframes hb-breathe{0%,100%{opacity:1}50%{opacity:.6}}
.hb-rays{position:absolute;left:50%;top:-30%;width:150%;height:150%;transform:translateX(-50%);pointer-events:none;background:repeating-conic-gradient(from 0deg at 50% 0%,rgba(255,220,150,.11) 0deg 5deg,transparent 5deg 16deg);-webkit-mask-image:radial-gradient(ellipse 60% 70% at 50% 0%,#000,transparent 75%);mask-image:radial-gradient(ellipse 60% 70% at 50% 0%,#000,transparent 75%);animation:hb-sway 24s ease-in-out infinite alternate}
@keyframes hb-sway{from{transform:translateX(-50%) rotate(-3deg)}to{transform:translateX(-50%) rotate(3deg)}}
.hb-lantern{position:absolute;width:230px;height:230px;border-radius:50%;pointer-events:none;background:radial-gradient(circle,rgba(255,200,110,.5),rgba(255,200,110,0) 68%);filter:blur(6px);animation:hb-breathe 5s ease-in-out infinite}
.hb-star{position:absolute;border-radius:50%;background:#FFF3D0;box-shadow:0 0 8px 2px rgba(255,235,190,.7);opacity:.3;animation:hb-twinkle 3.4s ease-in-out infinite}
@keyframes hb-twinkle{50%{opacity:1;transform:scale(1.5)}}
.hb-hero .hb-fly{width:8px;height:8px;background:#FFE7A8;box-shadow:0 0 18px 8px rgba(255,214,130,.5);filter:blur(.6px);opacity:.85;animation-name:hb-float}
.hb-hero .hb-fly:nth-child(3n){background:#FFD1B8;box-shadow:0 0 18px 8px rgba(255,190,160,.4)}
.hb-hero .hb-fly:nth-child(3n+1){background:#C9F0DC;box-shadow:0 0 18px 8px rgba(190,240,215,.4)}
@keyframes hb-float{0%,100%{transform:translate(0,0);opacity:.15}50%{transform:translate(20px,-34px);opacity:1}}
.hb-pill{border:1px solid rgba(255,226,160,.5);background:rgba(255,255,255,.09);color:#FBE7B4;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 0 24px -6px rgba(255,214,130,.5)}
.hb-shimmer{background:linear-gradient(100deg,#FFE9B0 0%,#CDEBD9 50%,#FFE9B0 100%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;text-shadow:none;filter:drop-shadow(0 0 16px rgba(255,214,130,.4));animation:hb-shine 9s linear infinite}
@keyframes hb-shine{to{background-position:200% 0}}
.hb-btn-gold,.hb-btn-glass,.hb-btn-ghost{display:inline-flex;min-height:44px;align-items:center;border-radius:999px;font-size:14px;transition:transform .2s ease,box-shadow .2s ease,background .2s ease}
.hb-btn-gold{padding:12px 28px;font-weight:700;color:#3B2D12;background:linear-gradient(135deg,#FFE6A8,#EDB85A);border:1px solid rgba(255,236,190,.8);box-shadow:0 0 0 4px rgba(255,214,130,.14),0 12px 32px -10px rgba(240,184,90,.75)}
.hb-btn-gold:hover{transform:translateY(-2px) scale(1.04);box-shadow:0 0 0 6px rgba(255,214,130,.22),0 16px 40px -8px rgba(240,184,90,.95)}
.hb-btn-glass{padding:12px 24px;font-weight:700;color:#FFF8EA;background:rgba(255,255,255,.13);border:1.5px solid rgba(255,255,255,.4);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.hb-btn-glass:hover{background:rgba(255,255,255,.22);transform:translateY(-2px)}
.hb-btn-ghost{padding:12px 20px;font-weight:600;color:#EADFC8;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.28)}
.hb-btn-ghost:hover{background:rgba(255,255,255,.14);transform:translateY(-2px)}
.hb-hero .hb-owl{filter:saturate(1) drop-shadow(0 0 18px rgba(255,214,130,.6))}
.hb-bubble{max-width:190px;padding:8px 14px;border-radius:16px 16px 4px 16px;font-size:13px;font-weight:600;color:#FFF8EA;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.hb-bubble-l{border-radius:16px 16px 16px 4px;max-width:260px;text-align:left}
@media (prefers-reduced-motion:reduce){.hb-glow,.hb-rays,.hb-lantern,.hb-star,.hb-shimmer,.hb-hero .hb-fly{animation:none!important}.hb-star{opacity:.7}.hb-rays{transform:translateX(-50%)}.hb-btn-gold:hover,.hb-btn-glass:hover,.hb-btn-ghost:hover{transform:none}}
@media (prefers-reduced-motion:reduce){.hb-pop{animation:none!important}.hb-par,.hb-fly,.hb-owl,.hb-sticker,.hb-trail span{animation:none!important;transform:none!important}.hb-rv,.hb-tilt{transition:none!important}.hb-js .hb-rv:not(.hb-in){opacity:1;transform:none}}
`
