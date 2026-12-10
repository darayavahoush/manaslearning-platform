import type { ChildProfile, IEPChecklistItem, IEPNextStep, ParsedKidReportSummary } from './types'

export const DOMAIN_CATALOG: Array<{ code: string; name: string; defaultOwner: IEPChecklistItem['owner'] }> = [
  { code: 'ATT', name: 'Attention & Task Sustenance', defaultOwner: 'Therapist' },
  { code: 'BEH', name: 'Behavioural & Impulse Regulation', defaultOwner: 'Therapist' },
  { code: 'SI', name: 'Sensory Processing & Integration', defaultOwner: 'Therapist' },
  { code: 'EXP', name: 'Expressive & Spontaneous Speech', defaultOwner: 'Therapist' },
  { code: 'REC', name: 'Receptive Language & Following Instructions', defaultOwner: 'Therapist' },
  { code: 'PRAG', name: 'Social Communication & Joint Attention', defaultOwner: 'Therapist' },
  { code: 'FM', name: 'Fine Motor & Pencil Grasp', defaultOwner: 'Therapist' },
  { code: 'GM', name: 'Gross Motor & Balance', defaultOwner: 'Therapist' },
  { code: 'ADL', name: 'Activities of Daily Living (ADL)', defaultOwner: 'Parent' },
  { code: 'LRC', name: 'Literacy, Reading & Phonological Decoding', defaultOwner: 'Therapist' },
  { code: 'WRT', name: 'Written Expression & Letter Orientation', defaultOwner: 'Teacher' },
  { code: 'NUM', name: 'Numeracy & Working Math', defaultOwner: 'Teacher' },
  { code: 'MEM', name: 'Working Memory & Sequencing', defaultOwner: 'Therapist' },
  { code: 'COG', name: 'Cognitive Flexibility & Problem Solving', defaultOwner: 'Therapist' },
]

/** Infer the canonical Manas clinical domain code and label from free text. */
export function inferDomainFromText(text: string): { code: string; name: string } {
  const t = text.toLowerCase()
  if (/speech|echolalia|spontaneous|verbal|vocal|articulation|phonation|fluency/.test(t)) {
    return { code: 'EXP', name: 'Expressive & Spontaneous Speech' }
  }
  if (/receptive|comprehension|listening|command|instruction/.test(t)) {
    return { code: 'REC', name: 'Receptive Language & Following Instructions' }
  }
  if (/social|eye contact|joint attention|turn[- ]?taking|pragmatic|peer|initiating interaction|autism/.test(t)) {
    return { code: 'PRAG', name: 'Social Communication & Joint Attention' }
  }
  if (/sensory|auditory|tactile|vestibular|gustatory|olfactory|texture|sound|spin|rock/.test(t)) {
    return { code: 'SI', name: 'Sensory Processing & Integration' }
  }
  if (/behav|regulation|routine|tantrum|mood|impulse|redirection|hyperactiv/.test(t)) {
    return { code: 'BEH', name: 'Behavioural & Impulse Regulation' }
  }
  if (/attention|focus|concentrat|distract|inattent|task engagement|finish/.test(t)) {
    return { code: 'ATT', name: 'Attention & Task Sustenance' }
  }
  if (/adl|daily living|dress|meal|toilet|self[- ]?care|brush|eating|pain/.test(t)) {
    return { code: 'ADL', name: 'Activities of Daily Living (ADL)' }
  }
  if (/fine motor|pincer|grip|pencil|scissor|handwriting/.test(t)) {
    return { code: 'FM', name: 'Fine Motor & Pencil Grasp' }
  }
  if (/gross motor|balance|posture|jump|walk/.test(t)) {
    return { code: 'GM', name: 'Gross Motor & Balance' }
  }
  if (/phon|rhyme|read|decod|literacy|dyslexia|sight word/.test(t)) {
    return { code: 'LRC', name: 'Literacy, Reading & Phonological Decoding' }
  }
  if (/mirror|b\/d|letter|spelling|writing|copy/.test(t)) {
    return { code: 'WRT', name: 'Written Expression & Letter Orientation' }
  }
  if (/memory|sequence|span|recall/.test(t)) {
    return { code: 'MEM', name: 'Working Memory & Sequencing' }
  }
  return { code: 'COG', name: 'Cognitive Flexibility & Problem Solving' }
}

/** Build an initial therapist-editable IEP checklist from uploaded PDF data or manual profile details. */
export function buildChecklistFromProfile(
  profile: ChildProfile,
  parsedReport?: ParsedKidReportSummary | null
): IEPChecklistItem[] {
  const items: IEPChecklistItem[] = []
  const seenKeys = new Set<string>()
  const seededDomains = new Set<string>()

  const pushItem = (item: Omit<IEPChecklistItem, 'id'>, skipIfDomainSeeded = false) => {
    const key = `${item.domainCode}:${item.label.toLowerCase().slice(0, 38)}`
    if (seenKeys.has(key)) return
    if (skipIfDomainSeeded && seededDomains.has(item.domainCode)) return
    seenKeys.add(key)
    seededDomains.add(item.domainCode)
    items.push({
      ...item,
      id: `chk-${items.length + 1}-${item.domainCode.toLowerCase()}`,
    })
  }

  // 1. Seed from uploaded PDF if present
  if (parsedReport?.checklistSeeds?.length) {
    for (const seed of parsedReport.checklistSeeds.slice(0, 9)) {
      pushItem({
        domainCode: seed.domainCode,
        domainName: seed.domainName,
        label: seed.label,
        targetNote: seed.targetNote,
        priority: seed.priority,
        checked: seed.checked,
        source: 'pdf',
        owner: seed.owner,
      })
    }
  }

  // 2. Seed from presentLevels entered or extracted (skip if PDF already seeded that domain)
  for (const pl of profile.presentLevels || []) {
    pushItem(
      {
        domainCode: pl.domainCode,
        domainName: pl.domainName,
        label: `Establish ${pl.level} baseline & structured trials for ${pl.domainName}`,
        targetNote: pl.baselineNote,
        priority: pl.level === 'L1' ? 'high' : 'medium',
        checked: true,
        source: parsedReport ? 'pdf' : 'assessment',
        owner: pl.domainCode === 'ADL' ? 'Parent' : 'Therapist',
      },
      Boolean(parsedReport?.checklistSeeds?.length)
    )
  }

  // 3. Seed from Parent / Teacher Priorities (up to 4)
  for (const pr of (profile.parentPriorities || []).filter((x) => x.trim().length > 2).slice(0, 4)) {
    const dom = inferDomainFromText(pr)
    pushItem(
      {
        domainCode: dom.code,
        domainName: dom.name,
        label: pr.trim(),
        targetNote: `Parent/teacher priority integrated into ${profile.mode} carryover and classroom cues.`,
        priority: 'high',
        checked: true,
        source: 'assessment',
        owner: dom.code === 'ADL' ? 'Parent' : 'Therapist',
      },
      Boolean(parsedReport?.checklistSeeds?.length)
    )
  }

  // 4. Add condition & assessment-derived essentials if checklist is still concise
  const diag = `${profile.primaryDiagnosis} ${(profile.secondaryConditions || []).join(' ')} ${profile.assessmentSummary}`.toLowerCase()

  if (/sensory|autism|asd/.test(diag)) {
    pushItem({
      domainCode: 'SI',
      domainName: 'Sensory Processing & Integration',
      label: 'Set up sensory diet & predictability check-in before tabletop demands',
      targetNote: 'Screen auditory/tactile triggers and confirm stop-signal consent before tactile or movement input.',
      priority: 'high',
      checked: true,
      source: 'assessment',
      owner: 'Therapist',
    })
  }
  if (/adhd|attention|hyperactiv|impuls/.test(diag)) {
    pushItem({
      domainCode: 'ATT',
      domainName: 'Attention & Task Sustenance',
      label: 'Chunk tabletop tasks into 5–8 min sprints with visual timer & movement breaks',
      targetNote: 'Target 80% task completion across 3 sessions using least-to-most prompting and immediate token feedback.',
      priority: 'high',
      checked: true,
      source: 'assessment',
      owner: 'Therapist',
    })
  }
  if (/speech|echolalia|slp|language|communicat/.test(diag)) {
    pushItem({
      domainCode: 'EXP',
      domainName: 'Expressive & Spontaneous Speech',
      label: 'Model spontaneous functional requesting & reduce immediate echolalia dependency',
      targetNote: 'Pair visual choice boards with 5-second wait time in natural play and snack routines.',
      priority: 'high',
      checked: true,
      source: 'assessment',
      owner: 'Therapist',
    })
  }
  if (/dyslexia|phon|reading|letter|mirror|wrt|lrc/.test(diag)) {
    pushItem({
      domainCode: 'LRC',
      domainName: 'Literacy, Reading & Phonological Decoding',
      label: 'Multisensory Orton-Gillingham sound-symbol drill & directional letter anchoring',
      targetNote: 'Sand-tray tracing + sound blending for confusable letters (b/d/p/q) at 85% accuracy.',
      priority: 'high',
      checked: true,
      source: 'assessment',
      owner: 'Therapist',
    })
  }
  if (/medication|asthma|seizure|epilepsy|regress|neurofeedback|eeg/.test(diag)) {
    pushItem({
      domainCode: 'COG',
      domainName: 'Medical & Developmental Monitoring',
      label: 'Coordinate medical/regression log & verify safety precautions with prescribing clinician',
      targetNote: 'Document sleep, alertness, medication timing, and any sudden skill shifts at weekly check-ins.',
      priority: 'watch',
      checked: true,
      source: 'pdf',
      owner: 'Multidisciplinary Team',
    })
  }

  // Always include home carryover & mid-term data review if under 8 items
  pushItem({
    domainCode: 'ADL',
    domainName: 'Activities of Daily Living (ADL)',
    label: `Share 2 daily Indian household carryover routines tailored for ${profile.childName || 'the child'}`,
    targetNote: 'Use familiar home items (steel katoris, kitchen sorting, uniform steps) 10 mins/day.',
    priority: 'medium',
    checked: true,
    source: 'assessment',
    owner: 'Parent',
  })

  return items
}

/** Dynamically compute prioritized clinical Next Steps from the therapist-edited IEP checklist. */
export function buildNextStepsFromChecklist(
  items: IEPChecklistItem[],
  profile: ChildProfile
): IEPNextStep[] {
  const active = items.filter((item) => item.checked)
  const child = profile.childName?.trim() || 'the child'
  const steps: IEPNextStep[] = []

  if (active.length === 0) {
    return [
      {
        id: 'ns-empty',
        timeframe: 'Immediate (Week 1)',
        owner: 'Therapist',
        action: 'Select or add at least one target in the Therapist IEP Checklist above.',
        rationale: 'Next steps automatically adapt to the goals and supports checked by the therapist.',
      },
    ]
  }

  const highItems = active.filter((i) => i.priority === 'high')
  const mediumItems = active.filter((i) => i.priority === 'medium')
  const watchItems = active.filter((i) => i.priority === 'watch')

  // 1. Immediate (Week 1)
  if (highItems.length > 0) {
    const primaryDomains = Array.from(new Set(highItems.map((i) => i.domainCode))).join(', ')
    steps.push({
      id: 'ns-week1-baseline',
      timeframe: 'Immediate (Week 1)',
      owner: 'Therapist',
      action: `Launch ${profile.mode === 'centre' ? 'clinic suite' : profile.mode} Week 1 baseline probes across top-priority domains (${primaryDomains}) for ${child}.`,
      rationale: highItems.slice(0, 2).map((i) => i.label).join(' · '),
      linkedChecklistId: highItems[0].id,
    })

    for (const item of highItems.slice(0, 3)) {
      steps.push({
        id: `ns-high-${item.id}`,
        timeframe: 'Immediate (Week 1)',
        owner: item.owner || 'Therapist',
        action: `${item.domainName} (${item.domainCode}): ${item.label}`,
        rationale: item.targetNote || `Marked High Priority (${profile.iepDurationWeeks}-week IEP focus).`,
        linkedChecklistId: item.id,
      })
    }
  }

  // 2. Short-Term (Weeks 2-4)
  if (mediumItems.length > 0 || highItems.length > 1) {
    const targets = mediumItems.length > 0 ? mediumItems : highItems.slice(1)
    for (const item of targets.slice(0, 3)) {
      steps.push({
        id: `ns-med-${item.id}`,
        timeframe: 'Short-Term (Weeks 2–4)',
        owner: item.owner || 'Therapist',
        action: `Run structured 10-trial progression & fade prompts for ${item.domainName}: ${item.label}`,
        rationale: item.targetNote || 'Target >=80% accuracy across 3 consecutive sessions before stepping up.',
        linkedChecklistId: item.id,
      })
    }
  }

  // 3. Home & School Carryover
  const parentOrSchoolItems = active.filter((i) => i.owner === 'Parent' || i.owner === 'Teacher' || i.domainCode === 'ADL')
  if (parentOrSchoolItems.length > 0) {
    for (const item of parentOrSchoolItems.slice(0, 2)) {
      steps.push({
        id: `ns-carry-${item.id}`,
        timeframe: 'Home & School Carryover',
        owner: item.owner,
        action: `${item.owner} Carryover: ${item.label}`,
        rationale: item.targetNote || `Embed into daily routine (${profile.mode === 'online' ? 'coach caregiver live on video' : 'send visual cue card home'}).`,
        linkedChecklistId: item.id,
      })
    }
  } else {
    steps.push({
      id: 'ns-carry-default',
      timeframe: 'Home & School Carryover',
      owner: 'Parent',
      action: `Brief ${child}'s caregivers on 10-minute home practice aligned to checked goals (${active.slice(0, 2).map((i) => i.domainCode).join(' & ')}).`,
      rationale: 'Consistent daily home and classroom cues accelerate generalisation outside therapy.',
    })
  }

  // 4. Review & Referral
  const midWeeks = Math.max(2, Math.round(profile.iepDurationWeeks / 2))
  if (watchItems.length > 0) {
    for (const w of watchItems) {
      steps.push({
        id: `ns-watch-${w.id}`,
        timeframe: 'Review & Referral',
        owner: w.owner || 'Multidisciplinary Team',
        action: `Monitor & Review (${w.domainCode}): ${w.label}`,
        rationale: w.targetNote || 'Re-evaluate at mid-term team check-in and escalate if regression or safety flags persist.',
        linkedChecklistId: w.id,
      })
    }
  }
  steps.push({
    id: 'ns-review-milestone',
    timeframe: 'Review & Referral',
    owner: 'Multidisciplinary Team',
    action: `Schedule ${midWeeks}-week Mid-Term Data Review & Parent Conference (${active.length} active checklist targets).`,
    rationale: 'Apply Manas progression rules: LEVEL_UP (>=80%), CONTINUE_NEW_MATERIALS (50–79%), or STEP_DOWN (<50%).',
  })

  return steps
}
