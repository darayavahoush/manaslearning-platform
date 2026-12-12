'use client'
import {useEffect, useRef, useState} from 'react'
import {useRouter} from 'next/navigation'
import ReactMarkdown from 'react-markdown'
import MiloAvatar from './MiloAvatar'
import {MILO_DEFINITIONS} from '../../lib/milo-definitions'

const API = process.env.NEXT_PUBLIC_MILO_API || '/api/milo'
const HUMAN_URL = '/consult'

const STARTERS = [
  'What is stimming?',
  'What is sensory integration?',
  'When should I see a therapist?',
  'Explore In Their World experiences',
]

type NavTarget = {
  label: string
  url: string
  badge?: string
}

const NAV_SHORTCUTS: NavTarget[] = [
  {label: 'In Their World Experiences', url: '/experience', badge: 'Interactive'},
  {label: 'ADHD: Study Desk', url: '/experience?module=adhd'},
  {label: 'Autism: Sensory Worlds', url: '/experience?module=autism'},
  {label: 'Dyslexia: Words on Paper', url: '/experience?module=dyslexia'},
  {label: 'Speech & Language', url: '/experience?module=speech'},
  {label: 'Dyscalculia: Do the Math', url: '/experience?module=dyscalculia'},
  {label: 'Dysgraphia: Write It Down', url: '/experience?module=dysgraphia'},
  {label: 'Auditory Processing', url: '/experience?module=auditory'},
  {label: 'Executive Functioning', url: '/experience?module=executive'},
  {label: 'Book Consultation', url: '/consult', badge: 'Free'},
  {label: 'Assessments Hub', url: '/assessments'},
  {label: 'Gamified ADHD Assessment', url: '/assessments/adhd', badge: 'New'},
  {label: 'Gamified Autism Profile', url: '/assessments/autism', badge: 'New'},
]

function findNavTargets(text: string): NavTarget[] {
  const lower = text.toLowerCase()
  const found: NavTarget[] = []

  if (lower.includes('adhd test') || lower.includes('adhd assessment') || lower.includes('focustrack')) {
    found.push({label: 'Take FocusTrack ADHD Assessment', url: '/assessments/adhd', badge: 'Gamified'})
  }
  if (lower.includes('autism test') || lower.includes('autism assessment') || lower.includes('prism')) {
    found.push({label: 'Take PRISM Autism Assessment', url: '/assessments/autism', badge: 'Gamified'})
  }
  if (lower.includes('adhd') || lower.includes('attention') || lower.includes('focus') || lower.includes('tabs')) {
    found.push({label: 'Try ADHD Experience', url: '/experience?module=adhd'})
  }
  if (lower.includes('autism') || lower.includes('sensory') || lower.includes('stimming') || lower.includes('overload')) {
    found.push({label: 'Try Autism Sensory World', url: '/experience?module=autism'})
  }
  if (lower.includes('dyslexia') || lower.includes('reading') || lower.includes('decoding')) {
    found.push({label: 'Try Dyslexia Experience', url: '/experience?module=dyslexia'})
  }
  if (lower.includes('speech') || lower.includes('stutter') || lower.includes('language') || lower.includes('words')) {
    found.push({label: 'Try Speech & Language Experience', url: '/experience?module=speech'})
  }
  if (lower.includes('dyscalculia') || lower.includes('math') || lower.includes('numbers') || lower.includes('calculation')) {
    found.push({label: 'Try Dyscalculia Experience', url: '/experience?module=dyscalculia'})
  }
  if (lower.includes('dysgraphia') || lower.includes('writing') || lower.includes('handwriting') || lower.includes('pencil')) {
    found.push({label: 'Try Dysgraphia Experience', url: '/experience?module=dysgraphia'})
  }
  if (lower.includes('auditory') || lower.includes('hearing') || lower.includes('listening') || lower.includes('noise')) {
    found.push({label: 'Try Auditory Processing Experience', url: '/experience?module=auditory'})
  }
  if (lower.includes('executive') || lower.includes('planning') || lower.includes('priorit') || lower.includes('organis')) {
    found.push({label: 'Try Executive Functioning Experience', url: '/experience?module=executive'})
  }
  if (lower.includes('experience') || lower.includes('in their world') || lower.includes('explore') || lower.includes('simulation')) {
    if (!found.some(f => f.url === '/experience')) {
      found.unshift({label: 'Explore All Experiences', url: '/experience', badge: 'All 8'})
    }
  }
  if (lower.includes('consult') || lower.includes('therapist') || lower.includes('doctor') || lower.includes('counsel') || lower.includes('appointment')) {
    found.push({label: 'Book a Free Consultation', url: '/consult', badge: 'Direct'})
  }
  if (lower.includes('assess') || lower.includes('screening') || lower.includes('test') || lower.includes('diagnos')) {
    found.push({label: 'View Available Assessments', url: '/assessments'})
  }

  return found.slice(0, 3)
}

function polishMiloReply(text: string): string {
  if (!text) return ''
  return text
    .replace(/\b(sign|signs|symptom|symptoms|trait|traits|indicator|indicators)\s+(?:of\s+)?autism\b/gi, '$1 of autism')
    .replace(/\b(sign|signs|symptom|symptoms|trait|traits|indicator|indicators)\s+(?:of\s+)?adhd\b/gi, '$1 of ADHD')
    .replace(/\b(delay|delays)\s+(?:in\s+)?speech\b/gi, '$1 in speech')
    .replace(/\b(delay|delays)\s+(?:in\s+)?language\b/gi, '$1 in language')
    .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?speech\b/gi, '$1 with speech')
    .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?reading\b/gi, '$1 with reading')
    .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?writing\b/gi, '$1 with writing')
    .replace(/\b(difficulty|difficulties)\s+(?:with\s+)?math(?:ematics)?\b/gi, '$1 with math')
    .replace(/\bVaakSiddhi\b/g, 'Vaaksudhi')
    .replace(/\bVaksudhi\b/g, 'Vaaksudhi')
    .trim()
}

const MSGS_KEY = 'milo-msgs'
const LANG_KEY = 'milo-lang'

// Replies are written by the server in the parent's language. Instant English answers below must not
// intercept Hindi / Tamil / Telugu (or Hinglish) questions.
const NON_ENGLISH_HINT =
  /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]|\b(kya|kaise|kyun|nahi|nahin|hai|hain|hota|hoti|mera|meri|baccha|bacha|bachha|bachhe|bolta|bolti|karoon|karun|karein|batao|madad|enna|eppadi|solla|pesala|cheppandi|emiti|matladadu)\b/i

const DEF_LEAD = /\b(what\s+is|what's|whats|what\s+are|define|explain|meaning\s+of|tell\s+me\s+about)\b/i

type Definition = (typeof MILO_DEFINITIONS)[string]

function findDefinition(q: string): Definition | null {
  for (const d of Object.values(MILO_DEFINITIONS)) {
    if (!new RegExp(d.pattern, 'i').test(q)) continue
    const short = (q.match(/\w+/g) || []).length <= 3
    if (short || DEF_LEAD.test(q)) return d
  }
  return null
}

const ACTION_TARGETS: Record<string, NavTarget> = {
  consult: {label: 'Book a Free Consultation', url: '/consult', badge: 'Free'},
  assessment: {label: 'Take a Free Assessment', url: '/assessments', badge: 'Free'},
}

function actionsToTargets(actions: string[] | undefined): NavTarget[] {
  const out: NavTarget[] = []
  for (const a of actions || []) {
    if (ACTION_TARGETS[a]) out.push(ACTION_TARGETS[a])
    else if (a.startsWith('experience:')) {
      const slug = a.slice('experience:'.length)
      const d = Object.values(MILO_DEFINITIONS).find((x) => x.experience === slug)
      out.push({label: d ? d.experience_label : 'Try the Experience', url: `/experience?module=${slug}`, badge: 'Interactive'})
    }
  }
  return out
}

// Source chips: real documents are downloaded (no extra tab); site pages open in the same tab.
function sourceHref(s: {doc_url: string}): string {
  const u = String(s.doc_url || '')
  if (/^https?:\/\//i.test(u)) return u
  if (u.startsWith('/api/')) return `${API}${u.replace(/^\/api/, '')}`
  return u || '/'
}
function isDocSource(s: {source: string}): boolean {
  return /\.(docx?|pdf)$/i.test(s.source)
}
function sourceLabel(s: {source: string}): string {
  const name = s.source.replace(/\.[a-z]+$/i, '')
  // "683 FAQs on Stimming and Sensory Integration Activities" -> "Download FAQs on Stimming and Sensory Integration Activities"
  return isDocSource(s) ? `Download ${name.replace(/^\d+\s+/, '')}` : name
}

const FAST_ANSWERS = [
  {
    match: /therapist|when should i see a therapist|when to see a therapist|consult a therapist|specialist/i,
    reply: "It's a wonderful idea to consult a specialist or therapist whenever you notice persistent challenges that affect your child's daily comfort, communication, or learning. Common times to seek guidance include delays in speech milestones, intense reactions to sounds or textures, difficulty with motor skills or handwriting, or frequent emotional overwhelm during everyday routines. Early guidance is gentle, playful, and gives your child tools to thrive. You can always book a free consultation with our team right here on the site!",
    sources: [{source: 'Manas Learning Clinical Guidance', section: '', snippet: 'Clinical guidance on milestones and therapy', doc_url: '/consult'}]
  },
  {
    match: /phonics jungle|phonics app/i,
    reply: "Phonics Jungle is our interactive early literacy mobile app designed to help young learners master letter sounds, phonemic awareness, and foundational reading skills through joyful, gamified adventures.",
    sources: [{source: 'Manas Learning Apps', section: '', snippet: 'Phonics Jungle literacy app', doc_url: '/'}]
  },
  {
    match: /what is stimming|stimming/i,
    reply: "Stimming—short for self-stimulatory behavior—refers to repetitive movements, sounds, or actions like hand-flapping, rocking, humming, repeating phrases, or spinning objects. Children use stimming to regulate their sensory systems, calm big emotions, express excitement, or focus their attention. Stimming is a natural and helpful coping mechanism; unless a behavior causes physical harm or distress, it should be respected and supported rather than suppressed.",
    sources: [{source: 'Manas Learning Clinical Guidance', section: '', snippet: 'Stimming and sensory regulation', doc_url: '/consult'}]
  },
  {
    match: /sensory integration|sensory processing/i,
    reply: "Sensory integration is how the brain receives, organizes, and responds to signals from all our senses—including sight, sound, touch, taste, smell, movement (vestibular), and body position (proprioception). For many neurodiverse children, sensory input can feel magnified or muted. Sensory integration support helps children feel safe and regulated in their bodies through tailored sensory activities, calming spaces, and practical accommodations.",
    sources: [{source: 'Manas Learning Clinical Guidance', section: '', snippet: 'Sensory integration and regulation', doc_url: '/consult'}]
  },
  {
    match: /in their world|experience|simulations?/i,
    reply: "In Their World is our interactive simulation suite at /experience designed to build genuine empathy for what neurodiverse children navigate every day. It features 8 hands-on modules (Autism, ADHD, Dyslexia, Speech & Language, Dyscalculia, Dysgraphia, Auditory Processing, and Executive Functioning) plus 2 illustrated storybooks ('A Day Through My Eyes' and 'Aarav's Day'). You can try them out anytime!",
    sources: [{source: 'Manas Learning In Their World', section: '', snippet: 'Interactive simulation suite', doc_url: '/experience'}]
  },
  {
    match: /founder|manasi|valluri|who started|who created|who runs/i,
    reply: "Manas Learning was founded by Manasi Valluri, a passionate pediatric developmental specialist and special educator with over 15+ years of clinical and educational experience. Based in Chennai, India, she established Manas Learning to provide holistic, empathetic, and evidence-based support spanning speech, sensory integration, dyslexia, ADHD, and personalized learning plans. You can book an expert consultation directly with her via our Book a Consultation page (/consult)!",
    sources: [{source: 'Manas Learning Founder Bio', section: '', snippet: 'Manasi Valluri, Founder & Director', doc_url: '/consult'}]
  },
  {
    match: /what is manas learning|services|where is your centre|where are you located|chennai/i,
    reply: "Manas Learning is an inclusive pediatric child development and learning centre based in Chennai, India. We partner with families and schools to provide Speech & Language therapy, Remedial Education (Dyslexia, Dyscalculia, Dysgraphia), Sensory Integration (Autism, ADHD), School Readiness/IEP guidance, and Parent Coaching. We also offer online consultations globally and create assistive tools like Vaaksudhi and Vaakify.",
    sources: [{source: 'Manas Learning Overview', section: '', snippet: 'About Manas Learning Centre', doc_url: '/consult'}]
  },
  {
    match: /vaaksudhi|vaaksiddhi|vaksudhi|breathing app/i,
    reply: "Vaaksudhi is our playful speech and breathing practice app on phone and laptop (at https://vaaksudhi.manaslearning.com). It turns respiratory control, sound practice, and voice modulation into joyful games for children, with clear progress tracking for parents and therapists.",
    sources: [{source: 'Manas Learning Assistive Apps', section: '', snippet: 'Vaaksudhi Speech & Breathing App', doc_url: 'https://vaaksudhi.manaslearning.com'}]
  },
  {
    match: /vaakify|vakify|speech repeater/i,
    reply: "Vaakify is our speech repetition and clarity practice app (at https://vaakify.manaslearning.com). It listens as your child repeats words aloud, provides immediate and motivating phonetic feedback, and allows replaying attempts to make home practice fun and effective.",
    sources: [{source: 'Manas Learning Assistive Apps', section: '', snippet: 'Vaakify Speech Repeater App', doc_url: 'https://vaakify.manaslearning.com'}]
  },
  {
    match: /how do i book|book a consultation|appointment|pricing|cost/i,
    reply: "You can easily book a consultation through our Book a Consultation page (/consult)! We offer a Free Discovery Consultation to discuss your initial questions, and comprehensive 1-on-1 Expert Consultations directly with our founder Manasi Valluri and senior specialists.",
    sources: [{source: 'Manas Learning Consultations', section: '', snippet: 'Consultation booking options', doc_url: '/consult'}]
  },
  {
    match: /adhd assessment|adhd test|focustrack/i,
    reply: "Manas FocusTrack is a play-based attention quest for children (a spotting game, a steering game, a sequence-memory game and a patience game) at /assessments/adhd. It gives parents a plain-language summary of counts and reaction speeds from one session. It is not a diagnosis and does not compare your child with other children. If you have concerns, please talk to a paediatrician or qualified clinician, or book a consultation at /consult.",
    sources: [{source: 'Manas Clinical Assessments', section: '', snippet: 'Manas FocusTrack ADHD Battery', doc_url: '/assessments/adhd'}]
  },
  {
    match: /autism assessment|autism test|prism/i,
    reply: "Manas PRISM is a play-based social and sensory quest for children (a gaze-following game, a feelings-matching game, a comfort sanctuary and a sorting game) at /assessments/autism. It gives parents a plain-language summary of what their child chose and how quickly. It is not a diagnosis. If you have concerns, please talk to a paediatrician or qualified clinician, or book a consultation at /consult.",
    sources: [{source: 'Manas Clinical Assessments', section: '', snippet: 'Manas PRISM Autism Profile', doc_url: '/assessments/autism'}]
  },
  {
    match: /assessments?|tests?|screeners?/i,
    reply: "You can find our play-based activities at /assessments: Manas FocusTrack (attention) and Manas PRISM (social and sensory comfort), plus screeners for reading, math, handwriting, speech and sensory processing. These are screening-style activities, not diagnoses. For concerns about your child, a consultation at /consult is the best next step.",
    sources: [{source: 'Manas Clinical Assessments', section: '', snippet: 'Assessments Hub', doc_url: '/assessments'}]
  }
]

function playMiloHoot() {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    const now = ctx.currentTime

    // Filter for warm, rounded wood-owl timbre
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(800, now)
    filter.connect(ctx.destination)

    // Tone 1: Gentle "Hoo" (~450Hz -> ~380Hz)
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(450, now)
    osc1.frequency.exponentialRampToValueAtTime(380, now + 0.22)
    gain1.gain.setValueAtTime(0, now)
    gain1.gain.linearRampToValueAtTime(0.08, now + 0.04)
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    osc1.connect(gain1)
    gain1.connect(filter)
    osc1.start(now)
    osc1.stop(now + 0.25)

    // Tone 2: Longer "Hooo-oooo" (~430Hz -> ~340Hz)
    const t2 = now + 0.28
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(430, t2)
    osc2.frequency.linearRampToValueAtTime(440, t2 + 0.06)
    osc2.frequency.exponentialRampToValueAtTime(340, t2 + 0.45)
    gain2.gain.setValueAtTime(0, t2)
    gain2.gain.linearRampToValueAtTime(0.09, t2 + 0.05)
    gain2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.48)
    osc2.connect(gain2)
    gain2.connect(filter)
    osc2.start(t2)
    osc2.stop(t2 + 0.5)
  } catch {
    /* audio context not permitted or unavailable */
  }
}

type Src = {source: string; section: string; snippet: string; doc_url: string}
type Msg = {
  role: 'user' | 'milo'
  text: string
  sources?: Src[]
  logId?: string | null
  tier?: string | null
  vote?: 'up' | 'down'
  declined?: boolean
  navTargets?: NavTarget[]
}

const LANGUAGES = [
  {code: 'en-IN', label: 'English', placeholder: 'Ask Milo a question or speak...'},
  {code: 'ta-IN', label: 'தமிழ்', placeholder: 'மிலோவிடம் கேளுங்கள் அல்லது பேசுங்கள்...'},
  {code: 'hi-IN', label: 'हिंदी', placeholder: 'मिलो से पूछें या बोलें...'},
  {code: 'te-IN', label: 'తెలుగు', placeholder: 'మిలోను అడగండి లేదా మాట్లాడండి...'},
]

export default function MiloChat() {
  const router = useRouter()
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: 'milo',
      text: "Hoo-hoo! I'm Milo, your pediatric learning companion. Ask me anything about stimming, sensory needs, speech, or everyday learning questions. I'm here to help!",
    },
  ])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0])
  const [restored, setRestored] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const recognitionRef = useRef<any>(null)
  const [sid, setSid] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      return sessionStorage.getItem('milo-sid')
    } catch {
      return null
    }
  })
  const end = useRef<HTMLDivElement>(null)

  // Keep the conversation (and language) for the whole browser session so it survives page changes.
  // Restored after mount (not in the initial state) so server and client markup match.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(MSGS_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) setMsgs(parsed)
      }
      const lang = sessionStorage.getItem(LANG_KEY)
      const found = LANGUAGES.find((l) => l.code === lang)
      if (found) setSelectedLang(found)
    } catch {}
    setRestored(true)
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!restored) return
    try {
      sessionStorage.setItem(MSGS_KEY, JSON.stringify(msgs.slice(-60)))
    } catch {}
  }, [msgs, restored])

  useEffect(() => {
    end.current?.scrollIntoView({behavior: 'smooth', block: 'end'})
  }, [msgs, busy])

  function toggleRecording() {
    if (typeof window === 'undefined') return
    const SpeechRec = (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).webkitSpeechRecognition

    if (!SpeechRec) {
      alert('Voice input is supported in Google Chrome, Safari, and Microsoft Edge.')
      return
    }

    if (isRecording) {
      try {
        recognitionRef.current?.stop()
      } catch {}
      setIsRecording(false)
      return
    }

    try {
      const rec = new SpeechRec()
      rec.lang = selectedLang.code
      rec.interimResults = true
      rec.continuous = false

      rec.onstart = () => {
        setIsRecording(true)
      }
      rec.onresult = (event: any) => {
        let transcript = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript
        }
        setText(transcript)
      }
      rec.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error)
        setIsRecording(false)
      }
      rec.onend = () => {
        setIsRecording(false)
      }

      recognitionRef.current = rec
      rec.start()
    } catch (err) {
      console.error('Failed to start speech recognition:', err)
      setIsRecording(false)
    }
  }

  async function send(q: string) {
    q = q.trim()
    if (!q || busy) return
    setText('')
    setBusy(true)
    setMsgs((m) => [...m, {role: 'user', text: q}])

    const nonEnglish = selectedLang.code !== 'en-IN' || NON_ENGLISH_HINT.test(q)

    // Definitions ("What is dyslexia?"): answer first, then suggest the matching simulator (instant, English)
    const def = nonEnglish ? null : findDefinition(q)
    if (def) {
      setTimeout(() => {
        setMsgs((m) => [
          ...m,
          {
            role: 'milo',
            text: `${def.answer}\n\n${def.simulator_line}`,
            tier: 'tier0',
            declined: false,
            navTargets: [
              {label: def.experience_label, url: `/experience?module=${def.experience}`, badge: 'Interactive'},
              ACTION_TARGETS.consult,
            ],
          },
        ])
        if (soundEnabled) playMiloHoot()
        setBusy(false)
      }, 180)
      return
    }

    // Check fast instant responses first (<180ms), English only
    for (const f of nonEnglish ? [] : FAST_ANSWERS) {
      if (f.match.test(q)) {
        setTimeout(() => {
          const targets = findNavTargets(`${q} ${f.reply}`)
          setMsgs((m) => [
            ...m,
            {
              role: 'milo',
              text: polishMiloReply(f.reply),
              sources: f.sources,
              tier: 'tier0',
              declined: false,
              navTargets: targets.length > 0 ? targets : undefined,
            },
          ])
          if (soundEnabled) playMiloHoot()
          setBusy(false)
        }, 180)
        return
      }
    }

    try {
      const r = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({session_id: sid, message: q, lang: selectedLang.code}),
      })
      if (r.status === 429) throw new Error('slow')
      if (!r.ok) throw new Error('fail')
      const j = await r.json()
      try { sessionStorage.setItem('milo-sid', j.session_id) } catch {}
      setSid(j.session_id)

      let raw = j.reply || ''
      if (raw.includes("I don't have solid enough") || raw.includes("check with a human")) {
        raw = "I want to make sure you get the most accurate, thoughtful guidance on that. For specific clinical questions like this, it's best to consult directly with a pediatric specialist or therapist. You can always book a consultation with our team right here on the site!"
      }

      const fromServer = actionsToTargets(j.actions)
      const targets = fromServer.length > 0 ? fromServer : findNavTargets(`${q} ${raw}`)
      setMsgs((m) => [
        ...m,
        {
          role: 'milo',
          text: polishMiloReply(raw),
          sources: j.sources,
          logId: j.log_id,
          tier: j.tier,
          declined: j.tier === 'none',
          navTargets: targets.length > 0 ? targets : undefined,
        },
      ])
      if (soundEnabled) playMiloHoot()
    } catch (e) {
      const isSlow = (e as Error).message === 'slow'
      const fallbackReply = isSlow
        ? 'Let me catch my breath for a moment. Please try again in a minute.'
        : 'Hoo-hoo! I couldn’t reach the server right now, but I can still guide you around the site. Where would you like to go?'
      const targets = findNavTargets(q)
      setMsgs((m) => [
        ...m,
        {
          role: 'milo',
          text: fallbackReply,
          navTargets: targets.length > 0 ? targets : [
            {label: 'In Their World Experiences', url: '/experience'},
            {label: 'Consultation Booking', url: '/consult'},
          ],
        },
      ])
      if (soundEnabled) playMiloHoot()
    }
    setBusy(false)
  }

  function handleNavigate(url: string) {
    router.push(url)
  }

  function vote(i: number, v: 'up' | 'down') {
    const m = msgs[i]
    if (!m.logId || m.vote) return
    setMsgs((all) => all.map((x, k) => (k === i ? {...x, vote: v} : x)))
    fetch(`${API}/feedback`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({log_id: m.logId, tier: m.tier, vote: v}),
    }).catch(() => {})
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background font-poppins">
      {/* Sound toggle subheader */}
      <div className="flex items-center justify-between border-b border-black/5 bg-emerald-50/50 px-4 py-1.5 text-xs text-foreground/70">
        <span className="flex items-center gap-1.5">
          <div className="h-4 w-4 shrink-0">
            <MiloAvatar />
          </div>
          <b>Milo Guide</b> · Always unhurried
        </span>
        <button
          type="button"
          onClick={() => setSoundEnabled((s) => !s)}
          className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-100/60"
          aria-label={soundEnabled ? 'Mute owl hoot sound' : 'Enable owl hoot sound'}
        >
          {soundEnabled ? (
            <>
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
              <span>Hoot sound ON</span>
            </>
          ) : (
            <>
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
              <span>Hoot sound OFF</span>
            </>
          )}
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-4" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.role === 'milo' && (
              <div className="mt-0.5 h-8 w-8 shrink-0 overflow-hidden rounded-full border border-card-green/30 bg-emerald-50 p-1 flex items-center justify-center shadow-sm transition-transform duration-500 motion-safe:animate-pulse" aria-hidden="true">
                <MiloAvatar />
              </div>
            )}
            <div className="max-w-[84%]">
              <div
                className={`rounded-2xl px-4 py-2.5 text-[14.5px] leading-relaxed shadow-sm transition-all ${
                  m.role === 'user'
                    ? 'whitespace-pre-wrap rounded-br-md bg-gradient-to-tr from-[#f47522] to-[#fb923c] text-white font-medium'
                    : 'rounded-bl-md border border-black/5 bg-white text-foreground [&_a]:text-primary [&_a]:underline [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-bold [&_li]:my-1 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_p]:my-2 [&_strong]:font-semibold [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5'
                }`}
              >
                {m.role === 'user' ? m.text : <ReactMarkdown>{m.text}</ReactMarkdown>}
              </div>

              {/* Navigation Action Buttons if relevant */}
              {m.navTargets && m.navTargets.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.navTargets.map((nav, nIdx) => (
                    <button
                      key={nIdx}
                      type="button"
                      onClick={() => handleNavigate(nav.url)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-xs transition hover:bg-emerald-100 hover:text-emerald-950"
                    >
                      <span>{nav.label}</span>
                      {nav.badge && (
                        <span className="rounded bg-emerald-200/80 px-1.5 py-0.2 text-[10px] text-emerald-900">
                          {nav.badge}
                        </span>
                      )}
                      <span>→</span>
                    </button>
                  ))}
                </div>
              )}

              {m.sources && m.sources.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {m.sources.slice(0, 2).map((s, k) => (
                    <a
                      key={k}
                      href={sourceHref(s)}
                      {...(isDocSource(s) ? {download: ''} : {})}
                      className="inline-flex items-center gap-1 max-w-full truncate rounded-full border border-card-green/20 bg-card-green/10 px-2.5 py-0.5 text-xs text-foreground/80 hover:bg-card-green/25"
                    >
                      <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                      </svg>
                      <span className="truncate">{sourceLabel(s)}</span>
                    </a>
                  ))}
                </div>
              )}
              {m.declined && (
                <a
                  href={HUMAN_URL}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-brand-orange px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-90"
                >
                  <span>Talk to an expert, book free counselling</span> →
                </a>
              )}
              {m.role === 'milo' && m.logId && (
                <div className="mt-1 flex items-center gap-1 text-xs">
                  <span className="text-gray-400 text-[11px] mr-1">Helpful?</span>
                  <button
                    onClick={() => vote(i, 'up')}
                    aria-label="Helpful"
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition hover:bg-card-green/20 ${m.vote === 'up' ? 'bg-card-green/30 font-bold' : 'opacity-60'}`}
                  >
                    <svg className="h-3 w-3 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
                    </svg>
                    <span>Yes</span>
                  </button>
                  <button
                    onClick={() => vote(i, 'down')}
                    aria-label="Not helpful"
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition hover:bg-card-green/20 ${m.vote === 'down' ? 'bg-card-green/30 font-bold' : 'opacity-60'}`}
                  >
                    <svg className="h-3 w-3 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3" />
                    </svg>
                    <span>No</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {msgs.length === 1 && !busy && (
          <div className="my-2 flex flex-wrap gap-2">
            {STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="rounded-full border border-card-green/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs transition hover:border-card-green hover:bg-emerald-50 hover:text-card-green"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {busy && (
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-card-green/30 bg-emerald-50 p-1 flex items-center justify-center shadow-sm" aria-hidden="true">
              <MiloAvatar />
            </div>
            <div className="flex gap-1.5 rounded-2xl rounded-bl-md border border-black/5 bg-white px-4 py-3 shadow-sm" aria-label="Milo is typing">
              {[0, 150, 300].map((d) => (
                <i key={d} className="h-2 w-2 animate-bounce rounded-full bg-card-green" style={{ animationDelay: `${d}ms` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="flex items-center gap-1.5 border-t border-black/5 bg-[#faf8f4] px-3 py-1.5 text-xs text-foreground/70">
        <span className="text-[11px] font-medium text-foreground/50 mr-1">Language:</span>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => { setSelectedLang(l); try { sessionStorage.setItem(LANG_KEY, l.code) } catch {} }}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
              selectedLang.code === l.code
                ? 'bg-card-green text-white shadow-xs'
                : 'bg-white border border-black/10 text-foreground/70 hover:bg-emerald-50 hover:text-emerald-800'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(text) }} className="border-t border-black/5 bg-white p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleRecording}
            aria-label={isRecording ? 'Stop listening' : 'Start voice input'}
            title={isRecording ? 'Listening... click to stop' : `Speak in ${selectedLang.label} (Free voice input)`}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
              isRecording
                ? 'border-red-500 bg-red-500 text-white animate-pulse shadow-md'
                : 'border-black/10 bg-[#faf8f4] text-foreground/70 hover:border-card-green hover:bg-emerald-50 hover:text-card-green'
            }`}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" y1="19" x2="12" y2="23"/>
              <line x1="8" y1="23" x2="16" y2="23"/>
            </svg>
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder={isRecording ? 'Listening... speak now' : selectedLang.placeholder}
            className="min-w-0 flex-1 rounded-full border border-black/10 bg-background px-4 py-2.5 text-sm outline-none focus:border-card-green focus:ring-2 focus:ring-card-green/30"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            aria-label="Send"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card-green text-white transition hover:opacity-90 disabled:opacity-40"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
        <p className="mt-2 text-center text-[11.5px] text-foreground/60 font-poppins">Milo shares pediatric developmental guidance, not medical advice.</p>
      </form>
    </div>
  )
}
