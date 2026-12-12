'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { generateIEPAndSessionPlan } from '@/lib/iep/generator'
import {
  buildChecklistFromProfile,
  buildNextStepsFromChecklist,
  DOMAIN_CATALOG,
} from '@/lib/iep/checklist'
import type {
  ChildProfile,
  IEPDocument,
  ReadySessionPlan,
  TherapistDiscipline,
  SessionMode,
  IEPGoal,
  SessionBlock,
  DataSheetRow,
  IEPCallRecord,
  IEPChecklistItem,
  ParsedKidReportSummary,
} from '@/lib/iep/types'

// Sample clinical presets for rapid therapist demonstration
const PRESETS: Record<string, Partial<ChildProfile>> = {
  adhd_6yo: {
    childName: 'Aarav Sharma',
    age: 6,
    gender: 'Male',
    primaryDiagnosis: 'Attention-Deficit / Hyperactivity Disorder (Combined Type)',
    secondaryConditions: ['Sensory Processing Sensitivity', 'Mild Fine Motor Incoordination'],
    discipline: 'ot',
    mode: 'centre',
    iepDurationWeeks: 8,
    assessmentSummary:
      'Sunbird Valley ADHD Quest & CPT-3 indicated significant lapses in sustained visual vigilance (Omission rate 32%, T=64) and motor impulsivity (Commission rate 28%, T=62). Flanker selective attention showed marked vulnerability under conflicting distractors. Sensory profile indicates high tactile and vestibular seeking behaviors.',
    parentPriorities: [
      'Sit through 15 minutes of school homework without jumping up',
      'Improve pencil grip stability and decrease hand fatigue during writing',
      'Learn calming strategies when experiencing emotional or sensory overwhelm',
    ],
    clinicianName: 'Dr. Priya Ramanathan',
    clinicianRole: 'Senior Occupational Therapist & Sensory Specialist',
    clinicianRegNo: 'OT-RCI-2018-8492',
  },
  asd_5yo: {
    childName: 'Ananya Deshmukh',
    age: 5,
    gender: 'Female',
    primaryDiagnosis: 'Autism Spectrum Disorder (Level 1 / Requiring Support)',
    secondaryConditions: ['Language Delay (Expressive)', 'Tactile Defensiveness'],
    discipline: 'slp',
    mode: 'online',
    iepDurationWeeks: 12,
    assessmentSummary:
      'Lantern Garden Quest revealed emerging joint attention (followed 45% of gaze cues) and difficulty recognizing subtle peer facial emotions. Receptive vocabulary is within functional limits, but expressive phrase expansion is limited to 2-word requests. Tactile defensiveness observed with sticky textures.',
    parentPriorities: [
      'Expand functional spontaneous speech from 2-word phrases to 3-4 word sentences',
      'Engage in 2-way turn-taking play with siblings at home without distress',
      'Tolerate grooming and self-care textures (bathing, tooth brushing)',
    ],
    clinicianName: 'Kavita Menon',
    clinicianRole: 'Lead Speech-Language Pathologist (SLP)',
    clinicianRegNo: 'SLP-RCI-2020-4109',
  },
  dyslexia_8yo: {
    childName: 'Rohan Iyer',
    age: 8,
    gender: 'Male',
    primaryDiagnosis: 'Specific Learning Disability (Dyslexia & Dysgraphia)',
    secondaryConditions: ['Auditory Working Memory Vulnerability'],
    discipline: 'special_ed',
    mode: 'home',
    iepDurationWeeks: 8,
    assessmentSummary:
      'The Whispering Library Screener highlighted phonological awareness deficits: rhyme recognition at 50% (chance level), beginning sound isolation at 40%, and significant letter orientation reversals (b/d/p/q). Auditory-verbal memory span was capped at 3 units.',
    parentPriorities: [
      'Read and blend grade-level 3-letter and 4-letter phonics patterns confidently',
      'Stop confusing b, d, p, and q in notebook classwork',
      'Complete school reading assignments independently with less frustration',
    ],
    clinicianName: 'Rajesh Mukherjee',
    clinicianRole: 'Senior Special Educator & Remedial Reading Specialist',
    clinicianRegNo: 'SE-RCI-2017-3312',
  },
}

// Initial clinical call timeline
const INITIAL_CALLS: IEPCallRecord[] = [
  {
    id: 'CALL-001-INTAKE',
    childName: 'Aarav Sharma',
    callTitle: 'Baseline Intake & Clinical Diagnostic Conference',
    callType: 'intake',
    callDate: '10 October 2026',
    attendees: ['Dr. Priya Ramanathan (OT)', 'Mother (Meera Sharma)', 'Class Teacher (Ms. Anjali)'],
    durationMinutes: 40,
    audioFileName: 'Aarav_Intake_Meeting_Oct10.m4a',
    rawTranscript: `Dr. Priya: Welcome Meera and Anjali. Today we are establishing baseline goals for Aarav following his Sunbird Valley quest.\nMother: Thank you doctor. At home, sitting for homework takes almost an hour because he fidgets constantly. He also complains his hand hurts when writing.\nTeacher: In school, Aarav understands concepts quickly, but he rushes through worksheets with careless errors. If there is hallway noise, he gets completely distracted.\nDr. Priya: That matches his CPT-3 omission and flanker vulnerability metrics. We will prioritize heavy proprioceptive warm-ups before homework and implement an 8-week Short-Term IEP focused on sensory regulation and pincer grip stamina.`,
    clinicalSummary: {
      executiveOverview: 'Baseline multidisciplinary intake conference establishing clinical priorities in sustained attention, motor impulsivity, and fine motor grip endurance.',
      parentTeacherObservations: [
        'Mother notes intense restlessness during evening homework sessions, requiring repeated reminders to remain seated.',
        'Teacher observes quick conceptual comprehension paired with high careless error rates due to impulsivity on timed tasks.',
        'Handwriting fatigue emerges after 5 minutes of continuous writing.',
      ],
      milestonesAndStrengths: [
        'Enthusiastic curiosity and quick visual problem solving.',
        'Responds warmly to 1-on-1 adult encouragement.',
      ],
      barriersAndChallenges: [
        'Hallway acoustic distractions disrupt classroom attention.',
        'Tight pencil grasp causes hand cramping.',
      ],
      goalsEvaluated: [
        {
          domain: 'Sensory Integration (SI)',
          observedStatus: 'Baseline level L1 Foundation established.',
          recommendedDecision: 'CONTINUE_NEW_MATERIALS',
          clinicalRationale: 'Initiate Floor Sticker Path and deep pressure input routines.',
        },
        {
          domain: 'Fine Motor (FM)',
          observedStatus: 'Static tripod grip with hyper-extended index joint.',
          recommendedDecision: 'BREAK_DOWN',
          clinicalRationale: 'Focus on hand-arch warmups (spider push-ups) before pencil tasks.',
        },
      ],
      homeRoutineAdherence: 'Family agreed to stage steel katoris and lentils for daily sorting carryover.',
      immediateActionItems: [
        { owner: 'Therapist', action: 'Draft 8-week Short-Term IEP with 2 clinic sessions per week.', deadline: '12 Oct 2026' },
        { owner: 'Parent', action: 'Implement evening floor mat stretch and dough kneading routine.', deadline: 'Daily' },
        { owner: 'Teacher', action: 'Place Aarav away from the classroom doorway to minimize hallway noise.', deadline: 'Immediate' },
      ],
      recommendedIEPUpdates: {
        presentLevelsDelta: 'Baseline established across SI (L1) and FM (L1).',
        newPriorityGoals: ['Sustain seated attention for 15 minutes', 'Dynamic tripod grasp with relaxed web space'],
        recommendedReviewDate: '08 November 2026',
      },
    },
  },
  {
    id: 'CALL-002-MIDTERM',
    childName: 'Aarav Sharma',
    callTitle: 'Week 4 Progress Review Call',
    callType: 'progress_4wk',
    callDate: '08 November 2026',
    attendees: ['Dr. Priya Ramanathan (OT)', 'Mother (Meera Sharma)'],
    durationMinutes: 30,
    audioFileName: 'Aarav_Week4_Review.m4a',
    rawTranscript: `Dr. Priya: Hi Meera, let us review Aarav\'s 4-week milestones.\nMother: Doctor, huge improvement! The dough kneading before homework has relaxed his grip, and he now sits through 12 to 14 minutes without jumping up.\nDr. Priya: That is fantastic. His clinic data sheet shows 80% accuracy on sensory stations across 3 consecutive sessions.\nMother: Can we start practicing letters with a pencil now instead of just chalk?\nDr. Priya: Yes! We will level up his tactile goal and introduce short triangular pencils.`,
    clinicalSummary: {
      executiveOverview: 'Midterm 4-week review showing strong progress in seated attention endurance and grip relaxation. Criterion met for Level 1 sensory tolerance.',
      parentTeacherObservations: [
        'Seated focus at home expanded from 5 minutes to 14 minutes with pre-homework proprioceptive dough kneading.',
        'Aarav actively asks for his "movement break" rather than bolting from his chair.',
      ],
      milestonesAndStrengths: [
        'Maintains calm arousal state for the first 30 minutes of clinical sessions.',
        'Mastered 80% accuracy on texture trail stations across 3 consecutive sessions.',
      ],
      barriersAndChallenges: [
        'Slight resistance when transitioning away from digital screen rewards.',
      ],
      goalsEvaluated: [
        {
          domain: 'Sensory Integration (SI)',
          observedStatus: 'Consistently completes dry texture station with minimal verbal prompt on 8 of 10 trials.',
          recommendedDecision: 'LEVEL_UP',
          clinicalRationale: 'Met 80% criterion across 3 consecutive sessions. Ready to advance to Level 2 Early (mixed texture path).',
        },
        {
          domain: 'Fine Motor (FM)',
          observedStatus: 'Improved web space stability; finger fatigue delayed to 10 minutes.',
          recommendedDecision: 'CONTINUE_NEW_MATERIALS',
          clinicalRationale: 'Transition from sidewalk chalk to short triangular pencils and clothes-peg pinch games.',
        },
      ],
      homeRoutineAdherence: 'Excellent family engagement: practiced sorting lentils and dough balls 5 evenings per week.',
      immediateActionItems: [
        { owner: 'Therapist', action: 'Update Objective 1 in IEP from L1 to L2 and adjust session plan.', deadline: 'Today' },
        { owner: 'Parent', action: 'Switch to short pencils for homework writing practice.', deadline: 'This week' },
      ],
      recommendedIEPUpdates: {
        presentLevelsDelta: 'Aarav has graduated from L1 Foundation to L2 Early in Sensory Modulation.',
        newPriorityGoals: ['Advance writing endurance to 15 minutes using dynamic tripod grip'],
        recommendedReviewDate: '08 December 2026',
      },
    },
  },
]

// The IEP APIs are team-only: send the token saved by the /team sign-in.
function teamKey(): string {
  try {
    return JSON.parse(sessionStorage.getItem('team-auth-session') || '{}').token || ''
  } catch {
    return ''
  }
}

export default function IEPPlannerPage() {
  // Intake State
  const [profile, setProfile] = useState<ChildProfile>({
    childName: 'Aarav Sharma',
    age: 6,
    gender: 'Male',
    primaryDiagnosis: 'Attention-Deficit / Hyperactivity Disorder (Combined Type)',
    secondaryConditions: ['Sensory Seeking', 'Fine Motor Stamina'],
    discipline: 'ot',
    mode: 'centre',
    iepDurationWeeks: 8,
    assessmentSummary:
      'Sunbird Valley Quest indicated elevated omission rate (32%) and impulsivity on Stop trials (28%). Flanker distractor filtering showed moderate vulnerability. Core strength in visual pattern matching.',
    parentPriorities: [
      'Sustain seated focus during 15-minute school tasks',
      'Develop pincer grip endurance for classroom writing',
      'Learn self-regulation breathing before explosive reactions',
    ],
    presentLevels: [],
    clinicianName: 'Dr. Priya Ramanathan',
    clinicianRole: 'Senior Occupational Therapist',
    clinicianRegNo: 'OT-RCI-2018-8492',
    date: '2026-11-12',
  })

  useEffect(() => {
    setProfile((prev) => ({ ...prev, date: new Date().toISOString().slice(0, 10) }))
  }, [])

  const [dpdpConsent, setDpdpConsent] = useState(true)
  const [activeTab, setActiveTab] = useState<'iep' | 'session' | 'datasheet' | 'calls'>('iep')
  const [workflowMode, setWorkflowMode] = useState<'automated' | 'specific'>('automated')
  const [centerLocation, setCenterLocation] = useState<'chennai' | 'blr' | 'online'>('chennai')
  const [iepDoc, setIepDoc] = useState<IEPDocument | null>(null)
  const [sessionPlan, setSessionPlan] = useState<ReadySessionPlan | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [isSignedOff, setIsSignedOff] = useState(false)

  // Kid PDF Upload & Parsed Report State
  const pdfInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadedPdfName, setUploadedPdfName] = useState<string | null>(null)
  const [isUploadingPdf, setIsUploadingPdf] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [parsedReport, setParsedReport] = useState<ParsedKidReportSummary | null>(null)

  // Editable Therapist IEP Checklist & Live Next Steps
  const [checklistItems, setChecklistItems] = useState<IEPChecklistItem[]>(() =>
    buildChecklistFromProfile({
      childName: 'Aarav Sharma',
      age: 6,
      gender: 'Male',
      primaryDiagnosis: 'Attention-Deficit / Hyperactivity Disorder (Combined Type)',
      secondaryConditions: ['Sensory Seeking', 'Fine Motor Stamina'],
      discipline: 'ot',
      mode: 'centre',
      iepDurationWeeks: 8,
      assessmentSummary:
        'Sunbird Valley Quest indicated elevated omission rate (32%) and impulsivity on Stop trials (28%). Flanker distractor filtering showed moderate vulnerability. Core strength in visual pattern matching.',
      parentPriorities: [
        'Sit through 15 minutes of school homework',
        'Develop pincer grip endurance for classroom writing',
        'Learn self-regulation breathing before explosive reactions',
      ],
      presentLevels: [],
      clinicianName: 'Dr. Priya Ramanathan',
      clinicianRole: 'Senior Occupational Therapist',
      date: '2026-11-12',
    })
  )
  const [checklistManuallyEdited, setChecklistManuallyEdited] = useState(false)
  const [newCheckLabel, setNewCheckLabel] = useState('')
  const [newCheckDomain, setNewCheckDomain] = useState('ATT')
  const [newCheckPriority, setNewCheckPriority] = useState<'high' | 'medium' | 'watch'>('high')
  const [newCheckOwner, setNewCheckOwner] = useState<IEPChecklistItem['owner']>('Therapist')

  const nextSteps = useMemo(
    () => buildNextStepsFromChecklist(checklistItems, profile),
    [checklistItems, profile]
  )

  useEffect(() => {
    if (checklistManuallyEdited || parsedReport) return
    setChecklistItems(buildChecklistFromProfile(profile))
  }, [
    checklistManuallyEdited,
    parsedReport,
    profile.childName,
    profile.primaryDiagnosis,
    profile.discipline,
    profile.mode,
    profile.assessmentSummary,
    profile.parentPriorities,
  ])

  const syncChecklistToIepDoc = (nextItems: IEPChecklistItem[]) => {
    setIepDoc((prev) =>
      prev
        ? {
            ...prev,
            verifiedChecklist: nextItems,
            nextSteps: buildNextStepsFromChecklist(nextItems, profile),
            lastUpdated: new Date().toISOString(),
          }
        : prev
    )
  }

  // Multi-Call State
  const [calls, setCalls] = useState<IEPCallRecord[]>(INITIAL_CALLS)
  const [selectedCall, setSelectedCall] = useState<IEPCallRecord | null>(INITIAL_CALLS[1])
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [showNewCallModal, setShowNewCallModal] = useState(false)
  const [newCallType, setNewCallType] = useState<IEPCallRecord['callType']>('progress_4wk')
  const [newCallTitle, setNewCallTitle] = useState('Week 4 Clinical Review Call')
  const [newCallAttendees, setNewCallAttendees] = useState('Dr. Priya Ramanathan (OT), Mother, Teacher')
  const [newCallText, setNewCallText] = useState('')
  const [audioFileName, setAudioFileName] = useState<string | null>(null)

  // Floating AI Co-Pilot State
  const [showCopilot, setShowCopilot] = useState(false)
  const [copilotMessages, setCopilotMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([
    {
      role: 'assistant',
      content: 'Hello Dr. Priya! I am your M.A.N.A.S Clinical AI Co-Pilot, connected to your Azure OpenAI service and your 161-goal knowledge repository. How can I help refine Aarav’s IEP or analyze his clinical calls today?',
    },
  ])
  const [copilotInput, setCopilotInput] = useState('')
  const [isCopilotLoading, setIsCopilotLoading] = useState(false)

  // Handle preset selection
  const loadPreset = (key: string) => {
    const p = PRESETS[key]
    if (p) {
      const nextProfile: ChildProfile = {
        ...profile,
        ...p,
        date: new Date().toISOString().slice(0, 10),
      }
      setProfile(nextProfile)
      setParsedReport(null)
      setUploadedPdfName(null)
      setPdfError(null)
      setChecklistItems(buildChecklistFromProfile(nextProfile))
      setChecklistManuallyEdited(false)
      setIepDoc(null)
      setSessionPlan(null)
      setIsSignedOff(false)
    }
  }

  // Handle Direct Kid Report PDF Upload
  const handlePdfUpload = async (file: File) => {
    setIsUploadingPdf(true)
    setPdfError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/iep/parse-pdf', {
        method: 'POST',
        headers: { 'x-team-key': teamKey() },
        body: fd,
      })
      const data = await res.json()
      if (!res.ok || !data.parsed) {
        throw new Error(data.error || 'Unable to read assessment PDF')
      }
      const parsed = data.parsed as ParsedKidReportSummary
      setParsedReport(parsed)
      setUploadedPdfName(file.name)

      const updatedProfile: ChildProfile = {
        ...profile,
        childName: parsed.childName || profile.childName,
        age: parsed.age || profile.age,
        grade: parsed.grade,
        primaryDiagnosis: parsed.primaryDiagnosis || profile.primaryDiagnosis,
        secondaryConditions: parsed.secondaryConditions?.length ? parsed.secondaryConditions : profile.secondaryConditions,
        discipline: parsed.discipline || profile.discipline,
        assessmentSummary: parsed.assessmentSummary || profile.assessmentSummary,
        parentPriorities: parsed.parentPriorities?.length ? parsed.parentPriorities : profile.parentPriorities,
        presentLevels: parsed.presentLevels?.length ? parsed.presentLevels : profile.presentLevels,
      }
      setProfile(updatedProfile)
      const seeded = parsed.checklistSeeds?.length
        ? parsed.checklistSeeds
        : buildChecklistFromProfile(updatedProfile, parsed)
      setChecklistItems(seeded)
      setChecklistManuallyEdited(false)
      setIepDoc(null)
      setSessionPlan(null)
      setIsSignedOff(false)
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF upload failed.')
    } finally {
      setIsUploadingPdf(false)
    }
  }

  // Refresh checklist items cleanly from entered child details
  const refreshChecklistFromDetails = () => {
    const regenerated = buildChecklistFromProfile(profile, parsedReport)
    setChecklistItems(regenerated)
    setChecklistManuallyEdited(false)
    syncChecklistToIepDoc(regenerated)
  }

  const toggleChecklistItem = (id: string) => {
    const next = checklistItems.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it))
    setChecklistItems(next)
    setChecklistManuallyEdited(true)
    syncChecklistToIepDoc(next)
  }

  const updateChecklistField = <K extends keyof IEPChecklistItem>(
    id: string,
    field: K,
    value: IEPChecklistItem[K]
  ) => {
    const next = checklistItems.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    setChecklistItems(next)
    setChecklistManuallyEdited(true)
    syncChecklistToIepDoc(next)
  }

  const removeChecklistItem = (id: string) => {
    const next = checklistItems.filter((it) => it.id !== id)
    setChecklistItems(next)
    setChecklistManuallyEdited(true)
    syncChecklistToIepDoc(next)
  }

  const addCustomChecklistItem = () => {
    if (!newCheckLabel.trim()) return
    const dom = DOMAIN_CATALOG.find((d) => d.code === newCheckDomain) || DOMAIN_CATALOG[0]
    const created: IEPChecklistItem = {
      id: `chk-custom-${Date.now()}`,
      domainCode: dom.code,
      domainName: dom.name,
      label: newCheckLabel.trim(),
      targetNote: 'Added by reviewing therapist.',
      priority: newCheckPriority,
      checked: true,
      source: 'therapist',
      owner: newCheckOwner,
    }
    const next = [created, ...checklistItems]
    setChecklistItems(next)
    setChecklistManuallyEdited(true)
    syncChecklistToIepDoc(next)
    setNewCheckLabel('')
  }

  // Generate Plan & IEP
  const handleGenerate = () => {
    const res = generateIEPAndSessionPlan({
      ...profile,
      checklistItems,
    })
    setIepDoc(res.iep)
    setSessionPlan(res.sessionPlan)
    setIsSignedOff(false)
  }

  // Word Document (.docx) Export
  const handleExportDocx = async () => {
    if (!iepDoc || !sessionPlan) return
    setIsExporting(true)
    try {
      const res = await fetch('/api/iep/export-docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-team-key': teamKey() },
        body: JSON.stringify({ iep: iepDoc, sessionPlan }),
      })
      if (!res.ok) throw new Error('Export failed')
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `MANAS_IEP_${profile.childName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.docx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      console.error(err)
      alert('Unable to export Word document. Please verify your connection or use Print/PDF.')
    } finally {
      setIsExporting(false)
    }
  }

  // Update a Short-Term Goal in the draft IEP
  const updateGoal = (index: number, field: keyof IEPGoal, value: string) => {
    if (!iepDoc) return
    const updated = [...iepDoc.section5_ShortTermObjectives]
    updated[index] = { ...updated[index], [field]: value }
    setIepDoc({
      ...iepDoc,
      section5_ShortTermObjectives: updated,
      lastUpdated: new Date().toISOString(),
    })
  }

  // Update a Data Sheet Row
  const updateDataRow = (index: number, field: keyof DataSheetRow, value: any) => {
    if (!sessionPlan) return
    const updated = [...sessionPlan.dataSheet]
    updated[index] = { ...updated[index], [field]: value }
    setSessionPlan({ ...sessionPlan, dataSheet: updated })
  }

  // Submit and Transcribe/Summarize New Call
  const handleProcessNewCall = async () => {
    setIsTranscribing(true)
    try {
      const res = await fetch('/api/iep/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-team-key': teamKey() },
        body: JSON.stringify({
          childName: profile.childName,
          callType: newCallType,
          callTitle: newCallTitle,
          callDate: new Date().toLocaleDateString('en-IN'),
          attendees: newCallAttendees.split(',').map((x) => x.trim()),
          rawTranscript: newCallText || `Clinical progress review for ${profile.childName} covering home routines, fine motor progress, and classroom focus.`,
          audioFileName: audioFileName || 'Voice_Recording.wav',
        }),
      })

      if (!res.ok) throw new Error('Call processing failed')
      const data = await res.json()
      if (data.call) {
        setCalls([data.call, ...calls])
        setSelectedCall(data.call)
        setShowNewCallModal(false)
        setNewCallText('')
        setAudioFileName(null)
      }
    } catch (e) {
      console.error(e)
      alert('Failed to transcribe call. Please check input.')
    } finally {
      setIsTranscribing(false)
    }
  }

  // Apply Call Findings to Current IEP
  const handleApplyCallToIEP = (call: IEPCallRecord) => {
    const summary = call.clinicalSummary
    const newSummaryText = `${profile.assessmentSummary}\n\n[Update from ${call.callTitle} on ${call.callDate}]:\n${summary.executiveOverview}\nPresent Levels Update: ${summary.recommendedIEPUpdates.presentLevelsDelta}`

    setProfile((prev) => ({
      ...prev,
      assessmentSummary: newSummaryText,
      parentPriorities: Array.from(new Set([...prev.parentPriorities, ...summary.recommendedIEPUpdates.newPriorityGoals])),
    }))

    // If an IEP exists, regenerate it with new call data
    const res = generateIEPAndSessionPlan({
      ...profile,
      assessmentSummary: newSummaryText,
      parentPriorities: Array.from(new Set([...profile.parentPriorities, ...summary.recommendedIEPUpdates.newPriorityGoals])),
    })
    setIepDoc(res.iep)
    setSessionPlan(res.sessionPlan)
    setActiveTab('iep')
    alert(`Applied findings from "${call.callTitle}" to the active IEP draft!`)
  }

  // Send message to Azure AI Co-Pilot
  const handleSendCopilot = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!copilotInput.trim() || isCopilotLoading) return

    const userText = copilotInput.trim()
    setCopilotInput('')
    setCopilotMessages((prev) => [...prev, { role: 'user', content: userText }])
    setIsCopilotLoading(true)

    try {
      const res = await fetch('/api/iep/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-team-key': teamKey() },
        body: JSON.stringify({
          message: userText,
          childContext: {
            name: profile.childName,
            age: profile.age,
            diagnosis: profile.primaryDiagnosis,
            discipline: profile.discipline,
            mode: profile.mode,
            callsCount: calls.length,
          },
          conversationHistory: copilotMessages.slice(-4),
        }),
      })

      const data = await res.json()
      setCopilotMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply || 'Decision support synthesized.' },
      ])
    } catch (err) {
      console.error(err)
      setCopilotMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Connection issue reaching Azure OpenAI service. Please check your credentials.' },
      ])
    } finally {
      setIsCopilotLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#1E293B] relative pb-16">
      {/* Clinician Portal Header */}
      <header className="border-b border-[#E2E8F0] bg-white sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/team" className="text-sm font-semibold text-[#0F766E] hover:underline flex items-center gap-1">
              ← Team Dashboard
            </Link>
            <span className="text-slate-300">|</span>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-2.5 py-1 rounded-full border border-teal-200">
              Clinical Decision Support
            </span>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 hidden md:block">
              MANAS IEP & 60-Minute Session Planner Agent
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCopilot(!showCopilot)}
              className="px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-lg border border-teal-500 bg-teal-50 text-teal-900 hover:bg-teal-100 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span>🤖</span>
              <span>{showCopilot ? 'Hide AI Co-Pilot' : 'AI Clinical Co-Pilot'}</span>
            </button>
            {iepDoc && (
              <>
                <button
                  type="button"
                  onClick={handleExportDocx}
                  disabled={isExporting}
                  className="px-4 py-2 text-xs sm:text-sm font-bold rounded-lg border border-[#0F766E] text-[#0F766E] bg-teal-50/50 hover:bg-teal-100/70 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span>📄</span>
                  <span>{isExporting ? 'Generating...' : 'Export Word (.docx)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 text-xs sm:text-sm font-bold rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5C58] transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <span>🖨️</span>
                  <span>Print / Save PDF</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Notice Banner */}
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 text-center font-medium flex items-center justify-center gap-2">
        <span>⚖️</span>
        <span>
          <strong>Clinical Decision Support Protocol:</strong> The AI agent drafts evidence-based goals and 60-minute blocks from the Manas Clinical Knowledge Base. The licensed therapist retains sole clinical responsibility to review, customize, and sign off.
        </span>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* HERO CLINICAL STUDIO BANNER */}
        <div className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-r from-teal-950 via-slate-900 to-teal-900 text-white shadow-xl">
          <div className="absolute inset-0 opacity-20 mix-blend-overlay pointer-events-none">
            <picture>
              <source srcSet="/decor/iep/iep-hero-clinical-studio.webp" type="image/webp" />
              <img src="/decor/iep/iep-hero-clinical-studio.jpg" alt="" className="w-full h-full object-cover" />
            </picture>
          </div>
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-teal-300 bg-teal-900/70 border border-teal-500/30 px-3 py-1 rounded-full">
                  M.A.N.A.S Clinical Decision Support Engine
                </span>
                <span className="text-xs font-semibold text-slate-300">
                  Pediatric IEP & 60-Minute Session Planner
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight">
                Individualized Pediatric Therapy & Session Architecture
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-2xl">
                Translate objective telemetric assessment findings into a defensible 10-section IEP, a ready-to-run 60-minute session flow, and progressive weekly decision rules grounded in 161 SMART goals and 85 clinically indexed activities.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-slate-300 font-medium">
                <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl backdrop-blur-xs">
                  🎯 161 SMART Goals (4 Levels)
                </span>
                <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl backdrop-blur-xs">
                  🧩 85 Activities & Safety Tags
                </span>
                <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl backdrop-blur-xs">
                  🇮🇳 30 Indian Household Adaptations
                </span>
                <span className="flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-3 py-1.5 rounded-xl backdrop-blur-xs">
                  🔒 DPDP Act 2023 Compliant
                </span>
              </div>
            </div>
            <div className="lg:col-span-4 hidden lg:block">
              <div className="relative rounded-2xl overflow-hidden border border-white/20 shadow-2xl aspect-[16/10] group">
                <picture>
                  <source srcSet="/decor/iep/iep-hero-clinical-studio.webp" type="image/webp" />
                  <img
                    src="/decor/iep/iep-hero-clinical-studio.jpg"
                    alt="M.A.N.A.S Collaborative Pediatric Studio"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </picture>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end p-3">
                  <span className="text-xs font-semibold text-white/90">Collaborative Clinical Studio</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* TOP: Intake Wizard Card */}
        <section className="bg-white rounded-3xl border border-[#CBD5E1] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">Child Intake &amp; Clinical Parameters</h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Upload a child&apos;s Manas / clinical assessment PDF or enter details below to assemble an editable IEP checklist, next steps, and 60-minute session plan.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500 uppercase">PDF Upload &amp; 1-Click Presets</span>
            </div>

            {/* Direct Kid Report PDF Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                const file = e.dataTransfer?.files?.[0]
                if (file) handlePdfUpload(file)
              }}
              className="rounded-2xl border-2 border-dashed border-teal-300 bg-gradient-to-r from-teal-50/80 via-emerald-50/50 to-white p-4 sm:p-5 transition hover:border-[#0F766E]"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-[#0F766E]">📄 Upload Child Assessment Report PDF</span>
                    <span className="text-xs font-bold bg-white text-teal-800 border border-teal-200 px-2.5 py-0.5 rounded-full">
                      Manas Assessment PDF · QEEG · Clinical Reports
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">
                    Drop a PDF here (e.g. Manas Assessment Report or gamified quest report PDF) to auto-fill child details, weaknesses, strengths, and seed the editable IEP checklist.
                  </p>
                  {uploadedPdfName && (
                    <p className="text-sm font-semibold text-emerald-700">
                      ✓ Loaded &amp; extracted: {uploadedPdfName} ({parsedReport?.rawPageCount || 1} pages · {parsedReport?.childName})
                    </p>
                  )}
                  {pdfError && (
                    <p role="alert" className="text-sm font-semibold text-rose-700">
                      {pdfError}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handlePdfUpload(file)
                      e.target.value = ''
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingPdf}
                    onClick={() => pdfInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-bold hover:bg-[#0D5C58] shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    {isUploadingPdf ? 'Extracting PDF...' : 'Choose Assessment PDF'}
                  </button>
                </div>
              </div>

              {parsedReport && (
                <div className="mt-4 pt-4 border-t border-teal-200/70 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div className="bg-white rounded-xl p-3 border border-slate-200">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 mb-1.5">
                      Extracted Weaknesses / Concerns
                    </h4>
                    {parsedReport.weaknesses.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm">
                        {parsedReport.weaknesses.slice(0, 5).map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-500 text-sm">Mapped from clinical narrative.</p>
                    )}
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-slate-200">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 mb-1.5">
                      Extracted Strengths
                    </h4>
                    {parsedReport.strengths.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm">
                        {parsedReport.strengths.slice(0, 5).map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-500 text-sm">Observed readiness noted in summary.</p>
                    )}
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-slate-200">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-teal-800 mb-1.5">
                      Therapy Recommendations
                    </h4>
                    {parsedReport.recommendations.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm">
                        {parsedReport.recommendations.slice(0, 5).map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-500 text-sm">{parsedReport.primaryDiagnosis}</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Visual Discipline Preset Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => loadPreset('adhd_6yo')}
                className={`group text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                  profile.discipline === 'ot' && profile.primaryDiagnosis === 'ADHD'
                    ? 'border-[#0F766E] bg-teal-50/70 ring-2 ring-[#0F766E]/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-slate-200 shadow-xs">
                  <picture>
                    <source srcSet="/decor/iep/iep-discipline-ot.webp" type="image/webp" />
                    <img src="/decor/iep/iep-discipline-ot.jpg" alt="Occupational Therapy" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  </picture>
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                    Occupational Therapy
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 truncate mt-1">ADHD 6yo · Aarav S.</h4>
                  <p className="text-sm text-slate-500 truncate">Clinic · Sensory & Fine Motor</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => loadPreset('asd_5yo')}
                className={`group text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                  profile.discipline === 'slp' && profile.primaryDiagnosis === 'Autism Spectrum Disorder'
                    ? 'border-[#0F766E] bg-teal-50/70 ring-2 ring-[#0F766E]/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-slate-200 shadow-xs">
                  <picture>
                    <source srcSet="/decor/iep/iep-discipline-slp.webp" type="image/webp" />
                    <img src="/decor/iep/iep-discipline-slp.jpg" alt="Speech Therapy" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  </picture>
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                    Speech & Language
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 truncate mt-1">Autism 5yo · Meera K.</h4>
                  <p className="text-sm text-slate-500 truncate">Online · Joint Attention & Gestures</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => loadPreset('dyslexia_8yo')}
                className={`group text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                  profile.discipline === 'special_ed' && profile.primaryDiagnosis === 'Dyslexia / Specific Learning Disability'
                    ? 'border-[#0F766E] bg-teal-50/70 ring-2 ring-[#0F766E]/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-slate-200 shadow-xs">
                  <picture>
                    <source srcSet="/decor/iep/iep-discipline-sped.webp" type="image/webp" />
                    <img src="/decor/iep/iep-discipline-sped.jpg" alt="Special Education" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  </picture>
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                    Special Education
                  </span>
                  <h4 className="text-xs font-bold text-slate-900 truncate mt-1">Dyslexia 8yo · Rohan M.</h4>
                  <p className="text-sm text-slate-500 truncate">Home · Multisensory Phonics</p>
                </div>
              </button>
            </div>

            {/* Workflow Mode Toggle & Multi-Center Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Planning Mode:
                </span>
                <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setWorkflowMode('automated')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      workflowMode === 'automated'
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>⚡</span>
                    <span>Option 1: Automated (1-Click Instant)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkflowMode('specific')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      workflowMode === 'specific'
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>🎛️</span>
                    <span>Option 2: Specific / Guided Controls</span>
                  </button>
                </div>
              </div>

              {/* Center Location Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase">Center:</span>
                <select
                  value={centerLocation}
                  onChange={(e) => setCenterLocation(e.target.value as 'chennai' | 'blr' | 'online')}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                >
                  <option value="chennai">📍 Chennai Centre (Adyar / Alwarpet)</option>
                  <option value="blr">📍 Bangalore Centre (Indiranagar / HSR)</option>
                  <option value="online">🌐 Online Telepractice Wing</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Col 1: Child Demographics */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Child Full Name
                </label>
                <input
                  type="text"
                  value={profile.childName}
                  onChange={(e) => setProfile({ ...profile, childName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Age (Years)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={18}
                    value={profile.age}
                    onChange={(e) => setProfile({ ...profile, age: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    IEP Duration
                  </label>
                  <select
                    value={profile.iepDurationWeeks}
                    onChange={(e) => setProfile({ ...profile, iepDurationWeeks: Number(e.target.value) as 4 | 8 | 12 })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  >
                    <option value={4}>4 Weeks (Short Block)</option>
                    <option value={8}>8 Weeks (Standard)</option>
                    <option value={12}>12 Weeks (Quarterly)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Primary Diagnosis / Condition
                </label>
                <input
                  type="text"
                  value={profile.primaryDiagnosis}
                  onChange={(e) => setProfile({ ...profile, primaryDiagnosis: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>
            </div>

            {/* Col 2: Clinical Discipline & Mode */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Therapist Discipline
                </label>
                <select
                  value={profile.discipline}
                  onChange={(e) => setProfile({ ...profile, discipline: e.target.value as TherapistDiscipline })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                >
                  <option value="ot">Occupational Therapy (Sensory, Fine/Gross Motor, ADL)</option>
                  <option value="slp">Speech-Language Pathology (Speech, Language, Pragmatics, Oromotor)</option>
                  <option value="special_ed">Special Education (Reading, Phonics, Spelling, Math, Attention)</option>
                  <option value="multidisciplinary">Multidisciplinary Integrated Team</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Session Delivery Mode
                </label>
                <select
                  value={profile.mode}
                  onChange={(e) => setProfile({ ...profile, mode: e.target.value as SessionMode })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                >
                  <option value="centre">Clinic Centre (Equipped Sensory Room & Tabletop)</option>
                  <option value="online">Online Teletherapy (Screen + Parent Facilitator + Camera Guidance)</option>
                  <option value="home">Home-Based (India Household Materials & Daily Routines)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Reviewing Clinician Name & Reg No.
                </label>
                <input
                  type="text"
                  value={`${profile.clinicianName} (${profile.clinicianRegNo || 'RCI On File'})`}
                  onChange={(e) => setProfile({ ...profile, clinicianName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>
            </div>

            {/* Col 3: Assessment Findings & Parent Priorities */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Assessment Findings &amp; Quest Metrics
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={profile.assessmentSummary}
                  onChange={(e) => setProfile({ ...profile, assessmentSummary: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  placeholder="Paste findings from Sunbird Valley, Lantern Garden, or clinical evaluations..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Parent / Teacher Priorities (1 per line)
                </label>
                <textarea
                  rows={2}
                  value={profile.parentPriorities.join('\n')}
                  onChange={(e) => setProfile({ ...profile, parentPriorities: e.target.value.split('\n').filter(Boolean) })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                  placeholder="e.g. Sit through homework, improve pencil grip..."
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="dpdp"
                  checked={dpdpConsent}
                  onChange={(e) => setDpdpConsent(e.target.checked)}
                  className="rounded text-[#0F766E] focus:ring-[#0F766E]"
                />
                <label htmlFor="dpdp" className="text-xs text-slate-600 cursor-pointer">
                  Parent consent on file under India DPDP Act 2023.
                </label>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs text-slate-500">
              Selected Bank: 161 Goals across 18 Domains · 85 Activities · 30 Indian Material Substitutions
            </span>
            <button
              type="button"
              onClick={handleGenerate}
              className="px-6 py-3 text-sm font-bold rounded-full bg-[#0F766E] text-white hover:bg-[#0D5C58] shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center gap-2"
            >
              <span>⚡</span>
              <span>Generate 10-Section Defensible IEP &amp; Ready 60-Min Plan</span>
            </button>
          </div>
        </section>

        {/* THERAPIST-EDITABLE IEP CHECKLIST & CHECKLIST-DRIVEN NEXT STEPS */}
        {profile.childName.trim().length > 0 && (
          <section className="bg-white rounded-3xl border border-[#CBD5E1] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
                    Therapist Review &amp; Triage
                  </span>
                  {checklistManuallyEdited && (
                    <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      Customized by Therapist
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5">
                  Editable IEP Checklist &amp; Next Steps for {profile.childName}
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Check, edit, prioritize, or add targets below. The clinical Next Steps panel updates automatically based on your verified checklist.
                </p>
              </div>
              <button
                type="button"
                onClick={refreshChecklistFromDetails}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ↻ Sync Checklist from Child Details
              </button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* LEFT: Editable IEP Checklist */}
              <div className="xl:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">
                    1. Therapist-Editable IEP Checklist ({checklistItems.filter((i) => i.checked).length}/{checklistItems.length} Active)
                  </h3>
                </div>

                {/* Quick Add Custom Checklist Target */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newCheckLabel}
                      onChange={(e) => setNewCheckLabel(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addCustomChecklistItem()}
                      placeholder="Add a custom checklist goal or support note..."
                      className="flex-1 min-w-[220px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                    />
                    <select
                      value={newCheckDomain}
                      onChange={(e) => setNewCheckDomain(e.target.value)}
                      className="px-3 py-2 text-sm font-semibold rounded-xl border border-slate-300 bg-white"
                    >
                      {DOMAIN_CATALOG.map((d) => (
                        <option key={d.code} value={d.code}>
                          {d.code} · {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={newCheckPriority}
                        onChange={(e) => setNewCheckPriority(e.target.value as 'high' | 'medium' | 'watch')}
                        className="px-3 py-1.5 text-sm font-semibold rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="high">High Priority (Week 1)</option>
                        <option value="medium">Medium (Weeks 2–4)</option>
                        <option value="watch">Watch / Medical Review</option>
                      </select>
                      <select
                        value={newCheckOwner}
                        onChange={(e) => setNewCheckOwner(e.target.value as IEPChecklistItem['owner'])}
                        className="px-3 py-1.5 text-sm font-semibold rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="Therapist">Owner: Therapist</option>
                        <option value="Parent">Owner: Parent</option>
                        <option value="Teacher">Owner: Teacher</option>
                        <option value="Multidisciplinary Team">Owner: Team</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={addCustomChecklistItem}
                      className="px-4 py-1.5 rounded-xl bg-[#0F766E] text-white text-sm font-bold hover:bg-[#0D5C58] cursor-pointer"
                    >
                      + Add Checklist Item
                    </button>
                  </div>
                </div>

                {/* Checklist Rows */}
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {checklistItems.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4 transition-all ${
                        item.checked
                          ? 'bg-white border-teal-200 shadow-2xs'
                          : 'bg-slate-50/70 border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={() => toggleChecklistItem(item.id)}
                          className="mt-1 h-5 w-5 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E] cursor-pointer"
                          aria-label={`Toggle ${item.label}`}
                        />
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200">
                                {item.domainCode} · {item.domainName}
                              </span>
                              <select
                                value={item.priority}
                                onChange={(e) =>
                                  updateChecklistField(item.id, 'priority', e.target.value as 'high' | 'medium' | 'watch')
                                }
                                className={`text-xs font-bold px-2.5 py-1 rounded-full border cursor-pointer ${
                                  item.priority === 'high'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : item.priority === 'medium'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-sky-50 text-sky-800 border-sky-200'
                                }`}
                              >
                                <option value="high">High Priority</option>
                                <option value="medium">Medium</option>
                                <option value="watch">Watch / Review</option>
                              </select>
                              <select
                                value={item.owner}
                                onChange={(e) =>
                                  updateChecklistField(item.id, 'owner', e.target.value as IEPChecklistItem['owner'])
                                }
                                className="text-xs font-semibold px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
                              >
                                <option value="Therapist">Therapist</option>
                                <option value="Parent">Parent</option>
                                <option value="Teacher">Teacher</option>
                                <option value="Multidisciplinary Team">Team</option>
                              </select>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeChecklistItem(item.id)}
                              className="text-xs font-bold text-slate-400 hover:text-rose-600 cursor-pointer px-1.5"
                              title="Remove item"
                            >
                              ✕ Remove
                            </button>
                          </div>

                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) => updateChecklistField(item.id, 'label', e.target.value)}
                            className="w-full px-3 py-1.5 text-sm font-semibold text-slate-900 rounded-lg border border-slate-200 focus:border-[#0F766E] focus:outline-none bg-slate-50/50"
                          />
                          <input
                            type="text"
                            value={item.targetNote}
                            onChange={(e) => updateChecklistField(item.id, 'targetNote', e.target.value)}
                            placeholder="Clinical measurement / prompt cue note..."
                            className="w-full px-3 py-1.5 text-sm text-slate-600 rounded-lg border border-slate-200 focus:border-[#0F766E] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* RIGHT: Dynamic Next Steps Derived from Checklist */}
              <div className="xl:col-span-5 rounded-2xl border border-teal-200 bg-gradient-to-b from-teal-50/60 to-white p-5 space-y-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Auto-Updated from Checked Items
                  </span>
                  <h3 className="text-lg font-black text-slate-900 mt-0.5">
                    2. Clinical Next Steps ({nextSteps.length})
                  </h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Concrete Week 1 actions, carryover tasks, and review triggers shaped directly by your checked targets.
                  </p>
                </div>

                <div className="space-y-3">
                  {nextSteps.map((step, idx) => (
                    <div key={step.id} className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-2xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            step.timeframe.startsWith('Immediate')
                              ? 'bg-rose-100 text-rose-800'
                              : step.timeframe.startsWith('Short-Term')
                              ? 'bg-teal-100 text-teal-900'
                              : step.timeframe.startsWith('Home')
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-sky-100 text-sky-900'
                          }`}
                        >
                          {idx + 1}. {step.timeframe}
                        </span>
                        <span className="text-xs font-bold text-slate-600">Owner: {step.owner}</span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 leading-snug">{step.action}</p>
                      <p className="text-sm text-slate-600 leading-snug">{step.rationale}</p>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleGenerate}
                  className="w-full py-3 px-4 rounded-xl bg-[#0F766E] text-white text-sm font-bold hover:bg-[#0D5C58] shadow-sm cursor-pointer"
                >
                  Apply Checklist &amp; Generate Full IEP Document →
                </button>
              </div>
            </div>
          </section>
        )}

        {/* RESULTS SECTION */}
        {iepDoc && sessionPlan && (
          <div className="space-y-6">
            {/* View Switcher Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveTab('iep')}
                  className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                    activeTab === 'iep'
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  📜 10-Section Short-Term IEP ({profile.iepDurationWeeks} Wks)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('session')}
                  className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                    activeTab === 'session'
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  ⏱️ Ready-to-Run 60-Minute Session Plan (6 Blocks)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('datasheet')}
                  className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                    activeTab === 'datasheet'
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  📊 Live Data & Decision Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('calls')}
                  className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'calls'
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  <span>📞</span>
                  <span>IEP Call Intelligence ({calls.length})</span>
                </button>
              </div>

              {/* Status & Sign Off Pill */}
              <div className="flex items-center gap-3">
                <span
                  className={`px-3 py-1 text-xs font-bold rounded-full border ${
                    isSignedOff
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-amber-50 text-amber-800 border-amber-300'
                  }`}
                >
                  {isSignedOff ? '✓ Clinician Signed Off' : '✎ Draft for Therapist Review'}
                </span>
                {!isSignedOff && (
                  <button
                    type="button"
                    onClick={() => setIsSignedOff(true)}
                    className="px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer shadow-xs"
                  >
                    Sign Off Document
                  </button>
                )}
              </div>
            </div>

            {/* TAB 1: 10-SECTION DEFENSIBLE IEP */}
            {activeTab === 'iep' && (
              <article className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-8">
                {/* Header */}
                <div className="border-b border-slate-200 pb-6 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold tracking-widest text-[#0F766E] uppercase">
                      Individualized Education Program · M.A.N.A.S Learning
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                      {profile.childName}’s Short-Term Clinical IEP
                    </h2>
                    <p className="text-sm text-slate-500 mt-1">
                      {profile.primaryDiagnosis} · {profile.age} Years · Horizon: {profile.iepDurationWeeks} Weeks · Discipline: {profile.discipline.toUpperCase()} · Mode: {profile.mode.toUpperCase()}
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p>Document ID: <span className="font-mono">{iepDoc.id}</span></p>
                    <p>Generated: {new Date(iepDoc.createdAt).toLocaleDateString('en-IN')}</p>
                    <p>Status: <strong className="text-slate-800">{isSignedOff ? 'Signed Off' : 'Therapist Draft'}</strong></p>
                  </div>
                </div>

                {/* 1. CHILD DETAILS */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">1</span>
                    Child Details and Relevant Background
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-400 font-medium">Child Name:</span>
                      <p className="font-bold text-slate-800 text-sm">{profile.childName}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Chronological Age:</span>
                      <p className="font-bold text-slate-800 text-sm">{profile.age} Years</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Primary Condition:</span>
                      <p className="font-bold text-slate-800">{profile.primaryDiagnosis}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">DPDP Act Compliance:</span>
                      <p className="font-bold text-emerald-700">Verified & Secure</p>
                    </div>
                  </div>
                </section>

                {/* 2. PRESENT LEVELS */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">2</span>
                    Present Levels of Performance (Baseline)
                  </h3>
                  <div className="space-y-2">
                    {iepDoc.section2_PresentLevels.map((pl, i) => (
                      <div key={i} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                        <span className="font-bold text-teal-800 text-sm">
                          {pl.domainName} ({pl.domainCode}) · Level {pl.level}:
                        </span>
                        <p className="text-slate-700 mt-1 leading-relaxed">{pl.baselineNote}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 3. STRENGTHS & PRIORITIES */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">3</span>
                    Strengths and Priority Areas
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200 space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">Observed Strengths</h4>
                      <ul className="text-xs space-y-1.5 text-slate-700">
                        {iepDoc.section3_StrengthsAndPriorities.strengths.map((s, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-emerald-600 font-bold">✓</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-200 space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800">Priority Areas for Intervention</h4>
                      <ul className="text-xs space-y-1.5 text-slate-700">
                        {iepDoc.section3_StrengthsAndPriorities.priorityAreas.map((p, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-amber-600 font-bold">⚠</span>
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>

                {/* 4. LONG-TERM GOALS */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">4</span>
                    Long-Term Functional Goals (3 to 6 Months)
                  </h3>
                  <div className="space-y-2">
                    {iepDoc.section4_LongTermGoals.map((ltg, idx) => (
                      <div key={idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                        <span className="font-bold text-slate-800">{ltg.domain} ({ltg.timeframe}):</span>
                        <p className="text-slate-700 mt-0.5">{ltg.goalStatement}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 5. SHORT-TERM OBJECTIVES (SMART) - EDITABLE */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">5</span>
                      Short-Term Objectives (SMART Goals · Editable by Therapist)
                    </h3>
                    <span className="text-xs text-slate-500 italic">Click into any field to tailor wording</span>
                  </div>

                  <div className="space-y-4">
                    {iepDoc.section5_ShortTermObjectives.map((goal, idx) => (
                      <div key={goal.id} className="p-5 bg-teal-50/40 rounded-2xl border border-teal-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 pb-2">
                          <span className="text-xs font-bold text-teal-800">
                            Objective {idx + 1} [{goal.id}] · {goal.domainName} ({goal.subDomain} · Level {goal.level})
                          </span>
                          <span className="text-xs font-semibold bg-white px-2 py-0.5 rounded border border-teal-200 text-teal-700">
                            Timeline: {goal.typicalTimeline}
                          </span>
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                            SMART Goal Statement
                          </label>
                          <textarea
                            rows={2}
                            value={goal.shortTermObjective}
                            onChange={(e) => updateGoal(idx, 'shortTermObjective', e.target.value)}
                            className="w-full p-2.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                          <div>
                            <label className="block text-xs font-bold uppercase text-slate-500 mb-0.5">Target Criterion</label>
                            <input
                              type="text"
                              value={goal.targetCriterion}
                              onChange={(e) => updateGoal(idx, 'targetCriterion', e.target.value)}
                              className="w-full p-2 rounded border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold uppercase text-slate-500 mb-0.5">Prompt Level</label>
                            <select
                              value={goal.promptLevel}
                              onChange={(e) => updateGoal(idx, 'promptLevel', e.target.value as any)}
                              className="w-full p-2 rounded border border-slate-300 bg-white"
                            >
                              <option value="Independent">Independent</option>
                              <option value="Verbal Prompt">Verbal Prompt</option>
                              <option value="Gestural / Visual">Gestural / Visual</option>
                              <option value="Hand-over-hand / Physical">Hand-over-hand / Physical</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold uppercase text-slate-500 mb-0.5">Mastery Rule</label>
                            <input
                              type="text"
                              value={goal.masteryRule}
                              onChange={(e) => updateGoal(idx, 'masteryRule', e.target.value)}
                              className="w-full p-2 rounded border border-slate-300 bg-white"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 6. STRATEGIES AND SUPPORTS */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">6</span>
                    Strategies, Accommodations and Supports
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                      <h4 className="font-bold text-slate-800 mb-2">Environmental Accommodations</h4>
                      <ul className="space-y-1.5 text-slate-600">
                        {iepDoc.section6_StrategiesAndSupports.environmentalAccommodations.map((a, i) => (
                          <li key={i}>• {a}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                      <h4 className="font-bold text-slate-800 mb-2">Sensory & Prompting Protocol</h4>
                      <ul className="space-y-1.5 text-slate-600">
                        {iepDoc.section6_StrategiesAndSupports.sensoryRegulationTools.map((s, i) => (
                          <li key={i}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>

                {/* 7. SESSION FREQUENCY & MODE */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">7</span>
                    Session Frequency and Mode Adaptations
                  </h3>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
                    <p>
                      <strong>Frequency: </strong>
                      {iepDoc.section7_SessionFrequencyAndMode.weeklySessions} sessions weekly ({iepDoc.section7_SessionFrequencyAndMode.sessionDurationMin} minutes per session)
                    </p>
                    <p><strong>Clinical Setting: </strong>{iepDoc.section7_SessionFrequencyAndMode.settingNotes}</p>
                    {iepDoc.section7_SessionFrequencyAndMode.onlineEquipmentSetup && (
                      <p className="text-teal-800 bg-teal-50 p-2.5 rounded-lg border border-teal-200">
                        <strong>Online Telepractice Setup: </strong>
                        {iepDoc.section7_SessionFrequencyAndMode.onlineEquipmentSetup}
                      </p>
                    )}
                  </div>
                </section>

                {/* 8. HOME PROGRAM TASKS (INDIAN ROUTINES) */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">8</span>
                    Home Carryover Program (Indian Household Routines)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {iepDoc.section8_HomeProgramTasks.map((task, i) => (
                      <div key={i} className="p-4 bg-amber-50/50 rounded-2xl border border-amber-200 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-amber-900 text-sm">{task.title}</h4>
                          <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-semibold">
                            {task.domains.join(', ')}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{task.whatToDo}</p>
                        <p className="text-slate-500 italic">Materials: {task.materialsNeeded}</p>
                        {task.caution && (
                          <p className="text-rose-700 font-semibold bg-rose-50 p-1.5 rounded">
                            Caution: {task.caution}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* 9. DATA COLLECTION METHOD */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">9</span>
                    Data Collection Method & Progression Rules
                  </h3>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
                    <p><strong>Scoring Protocol: </strong>{iepDoc.section9_DataCollectionMethod.scoringMetric}</p>
                    <p><strong>Progression & Step-Down Rules: </strong>{iepDoc.section9_DataCollectionMethod.decisionRulesSummary}</p>
                  </div>
                </section>

                {/* 10. REVIEW SCHEDULE & SAFETY CRITERIA */}
                <section className="space-y-3">
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">10</span>
                    Review Dates and Progression / Referral Criteria
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                      <p><strong>Mid-Term Review Date: </strong>{iepDoc.section10_ReviewSchedule.midTermReviewDate}</p>
                      <p><strong>Final Horizon Review Date: </strong>{iepDoc.section10_ReviewSchedule.finalReviewDate}</p>
                      <h4 className="font-bold text-slate-800 mt-2">Progression Criteria:</h4>
                      <ul className="space-y-1 text-slate-600">
                        {iepDoc.section10_ReviewSchedule.criteriaForProgression.map((cp, idx) => (
                          <li key={idx}>✓ {cp}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-4 bg-rose-50/60 rounded-2xl border border-rose-200 space-y-2">
                      <h4 className="font-bold text-rose-800">Safety Precautions & Referral Red Flags:</h4>
                      <ul className="space-y-1.5 text-rose-900">
                        {iepDoc.section10_ReviewSchedule.redFlagReferrals.map((rf, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span>⚠</span>
                            <span>{rf}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>

                {/* 11 & 12: VERIFIED CHECKLIST & NEXT STEPS */}
                {iepDoc.nextSteps && iepDoc.nextSteps.length > 0 && (
                  <section className="space-y-4 border-t border-slate-200 pt-6">
                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-teal-100 text-[#0F766E] text-xs font-bold flex items-center justify-center">11</span>
                      Clinical Next Steps (Based on Therapist Checklist)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {iepDoc.nextSteps.map((step, idx) => (
                        <div key={step.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0F766E] uppercase">{step.timeframe}</span>
                            <span className="text-xs font-semibold text-slate-500">{step.owner}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-900">{idx + 1}. {step.action}</p>
                          <p className="text-sm text-slate-600">{step.rationale}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* CLINICIAN SIGN-OFF BLOCK */}
                <section className="border-t-2 border-slate-200 pt-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900">Mandatory Clinical Review & Sign-Off</h3>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${isSignedOff ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {isSignedOff ? '✓ Completed' : 'Pending Sign-Off'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-400 font-medium">Reviewing Clinician:</span>
                      <p className="font-bold text-slate-800 text-sm mt-0.5">{iepDoc.clinicianReview.reviewedBy}</p>
                      <p className="text-slate-500">{iepDoc.clinicianReview.role}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Registration / License:</span>
                      <p className="font-bold text-slate-800 mt-0.5">{profile.clinicianRegNo || 'OT-RCI-2018-8492'}</p>
                      <p className="text-slate-500">Sign-Off Date: {new Date().toLocaleDateString('en-IN')}</p>
                    </div>
                    <div className="flex items-center">
                      {!isSignedOff ? (
                        <button
                          type="button"
                          onClick={() => setIsSignedOff(true)}
                          className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 cursor-pointer shadow-sm"
                        >
                          I Verify & Sign Off this IEP
                        </button>
                      ) : (
                        <div className="w-full p-2 rounded-xl bg-emerald-100 text-emerald-900 font-bold text-center text-xs border border-emerald-300">
                          Signed & Approved by Clinician
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              </article>
            )}

            {/* TAB 2: READY-TO-RUN 60-MINUTE SESSION PLAN */}
            {activeTab === 'session' && (
              <article className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-6">
                <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold tracking-widest text-[#0F766E] uppercase">
                      Ready-to-Run Clinical Execution Plan
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                      60-Minute Session Flow for {profile.childName}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      6 Standardized Blocks · Setting: {profile.mode.toUpperCase()} · Discipline: {profile.discipline.toUpperCase()}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 px-3 py-1 rounded-full">
                      Total Duration: 60 Minutes
                    </span>
                  </div>
                </div>

                {/* Illustrated Session Architecture Banner */}
                <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-emerald-50/50 to-amber-50/60 p-4 sm:p-5 flex flex-col md:flex-row items-center gap-5 shadow-xs">
                  <div className="w-full md:w-56 h-36 rounded-xl overflow-hidden border border-teal-300 shadow-md shrink-0">
                    <picture>
                      <source srcSet="/decor/iep/iep-session-flow.webp" type="image/webp" />
                      <img src="/decor/iep/iep-session-flow.jpg" alt="Session Flow Routine" className="w-full h-full object-cover" />
                    </picture>
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-900 bg-teal-100 px-2.5 py-0.5 rounded-full">
                        Standardized 6-Block Architecture
                      </span>
                      <span className="text-xs font-semibold text-slate-500">Fixed 60-Minute Structure</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      Sensory Regulation, Intensive SMART Practice & Home Carryover
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Every session transitions smoothly from regulation (Block 1–2) through intensive SMART goal practice with embedded 3-min resets (Block 3), collaborative play generalisation (Block 4), objective trial telemetry (Block 5), and caregiver routine coaching (Block 6).
                    </p>
                  </div>
                </div>

                <div className="space-y-6">
                  {sessionPlan.blocks.map((block) => (
                    <div
                      key={block.blockNumber}
                      className="p-6 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-4 hover:border-teal-300 transition-all"
                    >
                      {/* Block Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="w-9 h-9 rounded-xl bg-[#0F766E] text-white font-black text-sm flex items-center justify-center shadow-xs">
                            B{block.blockNumber}
                          </span>
                          <div>
                            <h3 className="text-base sm:text-lg font-black text-slate-900">{block.name}</h3>
                            <p className="text-xs text-slate-500 font-medium">
                              Clock: <span className="font-bold text-teal-800">{block.timeRange}</span> ({block.minutes} Minutes) · Purpose: {block.purpose}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700">
                            ID: {block.activityId}
                          </span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800">
                            {block.primaryDomain}
                          </span>
                        </div>
                      </div>

                      {/* Block Body */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        {/* Col 1: Execution */}
                        <div className="md:col-span-2 space-y-2">
                          <div>
                            <span className="font-bold text-slate-700 uppercase tracking-wider text-xs">
                              Clinical Procedure ({block.activityName})
                            </span>
                            <p className="text-slate-800 mt-1 leading-relaxed bg-white p-3 rounded-xl border border-slate-200">
                              {block.howItRuns}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div>
                              <span className="font-bold text-slate-700 text-xs">Prompting Hierarchy:</span>
                              <p className="text-slate-600 mt-0.5">{block.promptingHierarchy}</p>
                            </div>
                            <div>
                              <span className="font-bold text-slate-700 text-xs">What to Record:</span>
                              <p className="text-slate-600 mt-0.5">{block.whatToRecord}</p>
                            </div>
                          </div>
                        </div>

                        {/* Col 2: Materials & Adaptation */}
                        <div className="space-y-3 bg-white p-3.5 rounded-xl border border-slate-200">
                          <div>
                            <span className="font-bold text-slate-700 text-xs block">Materials:</span>
                            <p className="text-slate-600 mt-0.5">{block.materials}</p>
                          </div>

                          {block.indianSubstitutes && (
                            <div className="pt-2 border-t border-slate-100">
                              <span className="font-bold text-amber-800 text-xs block">
                                🇮🇳 Indian Household Substitute:
                              </span>
                              <p className="text-amber-900 mt-0.5">{block.indianSubstitutes}</p>
                            </div>
                          )}

                          {block.cameraView && (
                            <div className="pt-2 border-t border-slate-100">
                              <span className="font-bold text-sky-800 text-xs block">
                                📹 Telepractice Camera Angle:
                              </span>
                              <p className="text-sky-900 mt-0.5">{block.cameraView}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            )}

            {/* TAB 3: LIVE DATA SHEET & DECISION CODES */}
            {activeTab === 'datasheet' && (
              <article className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-6">
                <div className="border-b border-slate-200 pb-4">
                  <span className="text-xs font-bold tracking-widest text-[#0F766E] uppercase">
                    Session Telemetry & Progress Recording
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    Live Data Sheet & Progression Calculator
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Score trial attempts real-time during Block 5. The engine automatically suggests next-step clinical decision codes.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b-2 border-slate-200 bg-slate-50 text-slate-600 font-bold uppercase text-xs">
                        <th className="p-3">Target Skill / Goal ID</th>
                        <th className="p-3">Activity</th>
                        <th className="p-3">Attempted</th>
                        <th className="p-3">Correct</th>
                        <th className="p-3">Accuracy %</th>
                        <th className="p-3">Prompt Used</th>
                        <th className="p-3">Engagement (0-4)</th>
                        <th className="p-3">Suggested Decision Code</th>
                        <th className="p-3">Therapist Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessionPlan.dataSheet.map((row, idx) => {
                        const accuracy = row.attemptedTrials > 0 ? Math.round((row.correctTrials / row.attemptedTrials) * 100) : 0
                        const suggestedCode = accuracy >= 80 ? 'LEVEL_UP' : accuracy >= 50 ? 'CONTINUE_NEW_MATERIALS' : 'STEP_DOWN'

                        return (
                          <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/50">
                            <td className="p-3 font-bold text-slate-800">
                              {row.targetSkill}
                              <span className="block text-xs text-teal-700 font-mono">[{row.goalId}]</span>
                            </td>
                            <td className="p-3 text-slate-600">{row.activityId}</td>
                            <td className="p-3">
                              <input
                                type="number"
                                min={1}
                                max={50}
                                value={row.attemptedTrials}
                                onChange={(e) => updateDataRow(idx, 'attemptedTrials', Number(e.target.value))}
                                className="w-14 p-1 rounded border border-slate-300 text-center"
                              />
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                value={row.correctTrials}
                                onChange={(e) => updateDataRow(idx, 'correctTrials', Number(e.target.value))}
                                className="w-14 p-1 rounded border border-slate-300 text-center font-bold"
                              />
                            </td>
                            <td className="p-3 font-bold">
                              <span
                                className={`px-2 py-0.5 rounded text-xs ${
                                  accuracy >= 80
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : accuracy >= 50
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {accuracy}%
                              </span>
                            </td>
                            <td className="p-3">
                              <select
                                value={row.promptLevelUsed}
                                onChange={(e) => updateDataRow(idx, 'promptLevelUsed', e.target.value)}
                                className="p-1 rounded border border-slate-300 text-xs"
                              >
                                <option value="Independent">Independent</option>
                                <option value="Verbal Prompt">Verbal Prompt</option>
                                <option value="Gestural / Visual">Gestural / Visual</option>
                                <option value="Hand-over-hand">Hand-over-hand</option>
                              </select>
                            </td>
                            <td className="p-3">
                              <select
                                value={row.engagementScore}
                                onChange={(e) => updateDataRow(idx, 'engagementScore', Number(e.target.value))}
                                className="p-1 rounded border border-slate-300 text-xs"
                              >
                                <option value={4}>4 - Enthusiastic</option>
                                <option value={3}>3 - Active / Focused</option>
                                <option value={2}>2 - Moderate / Prompted</option>
                                <option value={1}>1 - Minimal / Reluctant</option>
                                <option value={0}>0 - Refusal / Overload</option>
                              </select>
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-1 rounded text-xs font-bold tracking-wider ${
                                  suggestedCode === 'LEVEL_UP'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                    : suggestedCode === 'CONTINUE_NEW_MATERIALS'
                                    ? 'bg-sky-50 text-sky-800 border border-sky-300'
                                    : 'bg-rose-50 text-rose-800 border border-rose-300'
                                }`}
                              >
                                {suggestedCode}
                              </span>
                            </td>
                            <td className="p-3">
                              <input
                                type="text"
                                value={row.clinicalObservation}
                                onChange={(e) => updateDataRow(idx, 'clinicalObservation', e.target.value)}
                                className="w-full min-w-[140px] p-1 rounded border border-slate-300"
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Decision Codes Reference */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
                  <h4 className="font-bold text-slate-800">Manas Weekly Decision Rules Reference:</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-slate-600">
                    <div>
                      <strong className="text-emerald-700">LEVEL_UP (≥80% across 3 sessions):</strong> Advance to next difficulty level (L1 → L2).
                    </div>
                    <div>
                      <strong className="text-sky-700">CONTINUE_NEW_MATERIALS (50-79%):</strong> Maintain target level but introduce new stimuli/toys to promote generalisation.
                    </div>
                    <div>
                      <strong className="text-rose-700">STEP_DOWN (&lt;50% across 3 sessions):</strong> Task-analyze into smaller micro-steps or increase prompt hierarchy.
                    </div>
                  </div>
                </div>
              </article>
            )}

            {/* TAB 4: MULTI-CALL IEP TRANSCRIPTS & SUMMARIES */}
            {activeTab === 'calls' && (
              <article className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-8">
                {/* Header */}
                <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold tracking-widest text-[#0F766E] uppercase">
                      Clinical Call Intelligence · Azure OpenAI Transcription & Summaries
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                      Multidisciplinary IEP Meeting Timeline
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      Transcribe and synthesize parent consultations, teacher conferences, and midterm reviews. Automatic goal progression tracking across multiple calls.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewCallModal(true)}
                    className="px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-[#0F766E] text-white hover:bg-[#0D5C58] shadow-md transition-all cursor-pointer flex items-center gap-2"
                  >
                    <span>🎙️</span>
                    <span>Transcribe & Summarize New Call</span>
                  </button>
                </div>

                {/* Illustrated Case Conference & Caregiver Partnership Banner */}
                <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/80 via-rose-50/40 to-teal-50/60 p-4 sm:p-5 flex flex-col md:flex-row items-center gap-5 shadow-xs">
                  <div className="w-full md:w-56 h-36 rounded-xl overflow-hidden border border-amber-300 shadow-md shrink-0">
                    <picture>
                      <source srcSet="/decor/iep/iep-care-conference.webp" type="image/webp" />
                      <img src="/decor/iep/iep-care-conference.jpg" alt="Caregiver Conference" className="w-full h-full object-cover" />
                    </picture>
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full">
                        Caregiver & Clinical Partnership
                      </span>
                      <span className="text-xs font-semibold text-slate-500">Multidisciplinary Review Synthesis</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      Automated Transcription, Clinical Decision Codes & Cross-Call Tracking
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Upload audio recordings from parent intake calls, teacher coordination meetings, or midterm milestone reviews. The AI extracts clinical insights, suggests weekly progression codes (LEVEL_UP, STEP_DOWN, etc.), and allows 1-click synchronisation back into the active IEP document.
                    </p>
                  </div>
                </div>

                {/* Call Timeline List & Details Split */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left Column: List of calls */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Logged IEP Calls ({calls.length})
                    </h3>
                    {calls.map((call) => (
                      <div
                        key={call.id}
                        onClick={() => setSelectedCall(call)}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                          selectedCall?.id === call.id
                            ? 'border-[#0F766E] bg-teal-50/60 shadow-xs'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                              call.callType === 'intake'
                                ? 'bg-blue-100 text-blue-800'
                                : call.callType === 'progress_4wk'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {call.callType === 'intake' ? 'Initial Intake' : call.callType === 'progress_4wk' ? 'Week 4 Review' : 'Term Review'}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">{call.callDate}</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 leading-snug">{call.callTitle}</h4>
                        <p className="text-xs text-slate-500 line-clamp-2">
                          {call.clinicalSummary.executiveOverview}
                        </p>
                        <div className="text-xs text-slate-400 flex items-center gap-2 pt-1 border-t border-slate-100">
                          <span>⏱️ {call.durationMinutes} mins</span>
                          <span>•</span>
                          <span>👥 {call.attendees.length} Attendees</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Right Column: Selected Call Detail & Summary */}
                  {selectedCall && (
                    <div className="lg:col-span-2 space-y-6 bg-slate-50/70 p-6 rounded-2xl border border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#0F766E] text-white">
                              {selectedCall.callType.toUpperCase()}
                            </span>
                            <h3 className="text-lg font-black text-slate-900">{selectedCall.callTitle}</h3>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            Date: <strong>{selectedCall.callDate}</strong> · Duration: <strong>{selectedCall.durationMinutes} mins</strong> · Attendees: {selectedCall.attendees.join(', ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyCallToIEP(selectedCall)}
                          className="px-4 py-2 text-xs font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                          title="Sync this call's clinical insights directly into the active Short-Term IEP draft"
                        >
                          <span>✨</span>
                          <span>Apply Findings to Current IEP Draft</span>
                        </button>
                      </div>

                      {/* 1. Executive Overview */}
                      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1.5">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Clinical Executive Overview
                        </span>
                        <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                          {selectedCall.clinicalSummary.executiveOverview}
                        </p>
                      </div>

                      {/* 2. Parent & Teacher Observations vs Strengths */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                          <h4 className="font-bold text-amber-900 uppercase tracking-wider text-xs">
                            Parent & Teacher Observations
                          </h4>
                          <ul className="space-y-1.5 text-slate-700">
                            {selectedCall.clinicalSummary.parentTeacherObservations.map((obs, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-amber-600 font-bold">•</span>
                                <span>{obs}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                          <h4 className="font-bold text-emerald-900 uppercase tracking-wider text-xs">
                            Functional Milestones & Gains
                          </h4>
                          <ul className="space-y-1.5 text-slate-700">
                            {selectedCall.clinicalSummary.milestonesAndStrengths.map((m, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-emerald-600 font-bold">✓</span>
                                <span>{m}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* 3. Goal Progression Evaluated */}
                      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Goals Evaluated & Manas Decision Codes
                        </h4>
                        <div className="space-y-2">
                          {selectedCall.clinicalSummary.goalsEvaluated.map((g, idx) => (
                            <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1 max-w-xl">
                                <strong className="text-slate-900">{g.domain}</strong>
                                <p className="text-slate-600">{g.observedStatus}</p>
                                <p className="text-slate-500 italic">Rationale: {g.clinicalRationale}</p>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded text-xs font-bold tracking-wider ${
                                  g.recommendedDecision === 'LEVEL_UP'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : g.recommendedDecision === 'CONTINUE_NEW_MATERIALS'
                                    ? 'bg-sky-100 text-sky-800 border border-sky-300'
                                    : 'bg-rose-100 text-rose-800 border border-rose-300'
                                }`}
                              >
                                {g.recommendedDecision}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 4. Action Items */}
                      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                        <h4 className="font-bold text-slate-800 uppercase tracking-wider text-xs">
                          Immediate Action Items & Ownership
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {selectedCall.clinicalSummary.immediateActionItems.map((act, idx) => (
                            <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                              <span className="font-bold text-teal-800 text-xs">{act.owner}</span>
                              <p className="text-slate-700 leading-snug">{act.action}</p>
                              <span className="text-xs text-slate-400 block">Due: {act.deadline}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 5. Collapsible Transcript */}
                      <details className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs">
                        <summary className="font-bold text-slate-700 cursor-pointer hover:text-teal-800">
                          View Verbatim Meeting Transcript ({selectedCall.audioFileName || 'Call Notes'})
                        </summary>
                        <pre className="mt-3 p-3 bg-slate-50 rounded-lg text-slate-700 font-mono text-sm whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                          {selectedCall.rawTranscript}
                        </pre>
                      </details>
                    </div>
                  )}
                </div>
              </article>
            )}
          </div>
        )}

        {/* NEW CALL TRANSCRIBE & SUMMARIZE MODAL */}
        {showNewCallModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🎙️</span>
                  <h3 className="text-lg font-black text-slate-900">Transcribe & Summarize IEP Call</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewCallModal(false)}
                  className="text-slate-400 hover:text-slate-700 text-lg font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Call Type</label>
                    <select
                      value={newCallType}
                      onChange={(e) => setNewCallType(e.target.value as any)}
                      className="w-full p-2 rounded-lg border border-slate-300"
                    >
                      <option value="intake">Initial Intake Meeting</option>
                      <option value="progress_4wk">Week 4 Progress Review</option>
                      <option value="term_review">Week 8/12 Term Review</option>
                      <option value="school_conference">School / Teacher Conference</option>
                      <option value="multidisciplinary">Multidisciplinary Team Conference</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Call Title</label>
                    <input
                      type="text"
                      value={newCallTitle}
                      onChange={(e) => setNewCallTitle(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-300"
                      placeholder="e.g. Week 4 Sensory Review"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Attendees (comma separated)</label>
                  <input
                    type="text"
                    value={newCallAttendees}
                    onChange={(e) => setNewCallAttendees(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300"
                    placeholder="Dr. Priya, Mother, Class Teacher"
                  />
                </div>

                {/* Audio Upload or Paste */}
                <div className="space-y-2">
                  <label className="block font-bold text-slate-600">Audio Recording (.m4a, .mp3, .wav) or Call Notes</label>
                  <div className="border-2 border-dashed border-teal-200 bg-teal-50/40 rounded-xl p-4 text-center">
                    <input
                      type="file"
                      accept="audio/*,.m4a,.mp3,.wav,.ogg,.webm"
                      id="call-audio"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                          setAudioFileName(file.name)
                          setNewCallText(`[Audio File Attached: ${file.name} - Size: ${Math.round(file.size / 1024)} KB]`)
                        }
                      }}
                    />
                    <label htmlFor="call-audio" className="cursor-pointer block">
                      <span className="text-2xl block mb-1">🎧</span>
                      <span className="font-bold text-teal-800 text-xs">
                        {audioFileName ? `Attached: ${audioFileName}` : 'Click to Upload IEP Audio Recording'}
                      </span>
                      <p className="text-sm text-slate-400 mt-0.5">Supports M4A, MP3, WAV voice memos from clinic or Zoom/Meet calls</p>
                    </label>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Or Paste Transcript / Clinical Meeting Notes</label>
                    <textarea
                      rows={5}
                      value={newCallText}
                      onChange={(e) => setNewCallText(e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-xs"
                      placeholder="Therapist: Good afternoon... Mother: In the evening Aarav completed his routines..."
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewCallModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={handleProcessNewCall}
                  className="px-5 py-2.5 text-xs font-bold rounded-lg bg-[#0F766E] text-white hover:bg-[#0D5C58] shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  <span>⚡</span>
                  <span>{isTranscribing ? 'Transcribing & Summarizing...' : 'Process with Azure AI'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FLOATING AI CLINICAL CO-PILOT DRAWER */}
        {showCopilot && (
          <aside className="fixed bottom-4 right-4 z-40 w-96 max-w-[calc(100vw-2rem)] bg-white rounded-3xl shadow-2xl border border-teal-200 flex flex-col h-[520px] overflow-hidden">
            {/* Header */}
            <div className="bg-[#0F766E] text-white p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">🤖</span>
                <div>
                  <h4 className="text-xs font-bold leading-tight">M.A.N.A.S Clinical AI Co-Pilot</h4>
                  <p className="text-sm text-teal-200">Powered by Azure OpenAI & Manas Clinical Banks</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCopilot(false)}
                className="text-white/80 hover:text-white font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Chat Body */}
            <div className="flex-1 p-3.5 overflow-y-auto space-y-3 text-xs bg-slate-50/50">
              {copilotMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-xs text-slate-400 mb-0.5 font-semibold">
                    {msg.role === 'user' ? 'You (Clinician)' : 'Clinical Co-Pilot'}
                  </span>
                  <div
                    className={`p-3 rounded-2xl max-w-[85%] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F766E] text-white rounded-br-xs'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs shadow-xs'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))}
              {isCopilotLoading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs italic">
                  <span className="animate-spin">🌀</span>
                  <span>Synthesizing decision support...</span>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSendCopilot} className="p-2.5 border-t border-slate-200 bg-white flex gap-2">
              <input
                type="text"
                value={copilotInput}
                onChange={(e) => setCopilotInput(e.target.value)}
                placeholder="Ask about goals, Indian substitutes, or call advice..."
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              />
              <button
                type="submit"
                disabled={isCopilotLoading || !copilotInput.trim()}
                className="px-3.5 py-2 bg-[#0F766E] text-white font-bold rounded-xl text-xs hover:bg-[#0D5C58] disabled:opacity-50 cursor-pointer shadow-xs"
              >
                Send
              </button>
            </form>
          </aside>
        )}
      </main>
    </div>
  )
}
