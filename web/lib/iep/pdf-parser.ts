import { extractText, getDocumentProxy } from 'unpdf'
import { buildChecklistFromProfile, inferDomainFromText } from './checklist'
import type {
  ChildProfile,
  DomainBaseline,
  IEPChecklistItem,
  ParsedKidReportSummary,
  TherapistDiscipline,
} from './types'

const SECTION_HEADINGS_MANAS = [
  'Developmental history',
  'Academic',
  'Academics',
  'Social communication',
  'Speech communication',
  'Speech and communication',
  'Behavioural regulation',
  'Behavioral regulation',
  'Sensory processing',
  'Activities of daily living',
  'Attention',
  'Hyperactive',
  'Working memory',
  'Phonological awareness',
  'Phonology & Literacy',
  'Visual-spatial orientation',
  'Impulse control',
  'Joint attention & Social cognition',
]

function domainInfoForSection(sectionTitle: string): { code: string; name: string } {
  const s = sectionTitle.toLowerCase()
  if (s.includes('speech')) return { code: 'EXP', name: 'Speech and Communication' }
  if (s.includes('social') || s.includes('joint attention')) return { code: 'PRAG', name: 'Social Communication' }
  if (s.includes('behav')) return { code: 'BEH', name: 'Behavioural Regulation' }
  if (s.includes('sensory')) return { code: 'SI', name: 'Sensory Processing' }
  if (s.includes('daily living') || s.includes('adl')) return { code: 'ADL', name: 'Activities of Daily Living' }
  if (s.includes('attention')) return { code: 'ATT', name: 'Attention' }
  if (s.includes('hyperact') || s.includes('impulse')) return { code: 'BEH', name: 'Hyperactivity & Impulse Regulation' }
  if (s.includes('memory')) return { code: 'MEM', name: 'Working Memory' }
  if (s.includes('phon') || s.includes('visual-spatial') || s.includes('literacy')) {
    return { code: 'LRC', name: 'Reading & Phonology' }
  }
  if (s.includes('academic')) return { code: 'LRC', name: 'Academics' }
  return inferDomainFromText(sectionTitle)
}

function cleanLine(line: string): string {
  return line.replace(/^[•➢▶▪◦\-\*\u2022\u27A2]+\s*/, '').replace(/\s+/g, ' ').trim()
}

function inferDiagnosisAndDiscipline(fullText: string): {
  primaryDiagnosis: string
  secondaryConditions: string[]
  discipline: TherapistDiscipline
} {
  const t = fullText.toLowerCase()
  const conditions: string[] = []

  if (/autism|asd|echolalia|joint attention/.test(t)) conditions.push('Autism Spectrum Disorder (ASD)')
  if (/adhd|attention-deficit|attention deficit|hyperactiv|inattent/.test(t)) conditions.push('ADHD / Attention & Executive Regulation')
  if (/dyslexia|phonological|mirror[- ]letter|decoding|reading fluency/.test(t)) conditions.push('Dyslexia / Specific Learning Disability')
  if (/sensory processing|sensory integration|sensory[- ]seeking|auditory hypersensitivity/.test(t)) {
    conditions.push('Sensory Processing Challenges')
  }
  if (/speech|spontaneous speech|language delay/.test(t) && !conditions.some((c) => c.includes('Autism'))) {
    conditions.push('Speech-Language Delay')
  }

  let primaryDiagnosis = conditions[0] || 'Developmental Support Needed'
  if (conditions.length >= 2 && conditions[0].includes('Autism') && conditions[1].includes('ADHD')) {
    primaryDiagnosis = 'Mild ASD with ADHD & Sensory Processing Features'
  }

  const hasSlp = /speech therapy|speech language|social communication|echolalia/.test(t)
  const hasOt = /occupational therapy|sensory integration|daily living|fine motor|brain gym/.test(t)
  const hasSped = /dyslexia|phonics|reading|academics|special education|attention exercise/.test(t)

  let discipline: TherapistDiscipline = 'multidisciplinary'
  const count = [hasSlp, hasOt, hasSped].filter(Boolean).length
  if (count === 1) {
    if (hasSlp) discipline = 'slp'
    else if (hasOt) discipline = 'ot'
    else if (hasSped) discipline = 'special_ed'
  } else if (count >= 2) {
    discipline = 'multidisciplinary'
  }

  return {
    primaryDiagnosis,
    secondaryConditions: conditions.slice(1),
    discipline,
  }
}

function parseManasReport(pages: string[], fullText: string): ParsedKidReportSummary {
  const page1Lines = (pages[0] || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  // Child name on Page 1 usually sits immediately after ASSESSMENT REPORT
  let childName = 'Child'
  const reportIdx = page1Lines.findIndex((l) => /ASSESSMENT\s+REPORT/i.test(l))
  if (reportIdx >= 0 && page1Lines[reportIdx + 1]) {
    const candidate = page1Lines[reportIdx + 1]
    if (!/^Grade|^Age|^MANAS/i.test(candidate)) {
      childName = candidate
    }
  } else {
    const nameMatch = fullText.match(/Name\s*:\s*([A-Za-z .'-]{2,40})/i)
    if (nameMatch) childName = nameMatch[1].trim()
  }

  // Grade & Age
  const gradeMatch = fullText.match(/Grade\s*[:\-]?\s*([^\n\r]{1,25})/i)
  const grade = gradeMatch ? gradeMatch[1].trim() : undefined

  const ageYMMatch = fullText.match(/Age\s*[:\-]?\s*(\d{1,2})\s*Years?(?:\s*(\d{1,2})\s*months?)?/i)
  let age = 6
  let ageDisplay: string | undefined
  if (ageYMMatch) {
    const yrs = Number(ageYMMatch[1])
    const mos = ageYMMatch[2] ? Number(ageYMMatch[2]) : 0
    age = Math.max(3, Math.min(18, Math.round(yrs + mos / 12)))
    ageDisplay = ageYMMatch[2] ? `${yrs} Years ${mos} months` : `${yrs} Years`
  }

  // Highlights (Test Date, Time Taken, Date of Report)
  const testDateMatch = fullText.match(/Test Date\s+(?:Time Taken\s+)?\n?\s*([^\n\r]+)/i)
  const reportDateMatch = fullText.match(/Date of Report\s+(?:No\.? of Questions\s+)?\n?\s*([^\n\r]+)/i)

  // Domain narratives from Report Analysis
  const narrativeDomains: Array<{ heading: string; text: string }> = []
  const analysisSegment = fullText.split(/Overall result/i)[0] || fullText
  const headingPattern = new RegExp(
    `[•➢\\-\\*]?\\s*(${SECTION_HEADINGS_MANAS.join('|')})\\s*:\\s*`,
    'gi'
  )
  const matches = Array.from(analysisSegment.matchAll(headingPattern))
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]
    const heading = m[1].trim()
    const start = (m.index ?? 0) + m[0].length
    const nextStart = i + 1 < matches.length ? (matches[i + 1].index ?? analysisSegment.length) : analysisSegment.length
    let body = analysisSegment.slice(start, nextStart)
    // Stop before "Result:" if this is the final domain narrative
    const resSplit = body.split(/\n\s*Result\s*:/i)[0]
    body = resSplit.replace(/Report Analysis/gi, '').replace(/\s+/g, ' ').trim()
    if (body) {
      narrativeDomains.push({ heading, text: body })
    }
  }

  // Result narrative block
  let resultNarrative = ''
  const resultMatch = fullText.match(/Result\s*:\s*([\s\S]*?)(?:Overall result|Weakness|Strengths|--- PAGE|$)/i)
  if (resultMatch) {
    resultNarrative = resultMatch[1].replace(/\s+/g, ' ').trim()
  }

  // Overall result explicit numeric scores (e.g. "Attention 40/100" or "Attention: 40%")
  const explicitScores = new Map<string, number>()
  for (const h of SECTION_HEADINGS_MANAS) {
    const scMatch = fullText.match(new RegExp(`${h}\\s*(?:[:\\-]|\\n)\\s*(\\d{1,3})\\s*(?:\\/\\s*100|%)`, 'i'))
    if (scMatch) {
      explicitScores.set(h.toLowerCase(), Math.max(0, Math.min(100, Number(scMatch[1]))))
    }
  }

  // Weakness / Strengths / Therapy recommendation card blocks (handles BOTH Canva reverse-order & standard top-down HTML order)
  const cardSourcePages = pages.filter((p) => /\bWeakness\b/i.test(p) || /\bTherapy recommendation/i.test(p))
  const rawTail = (cardSourcePages.length ? cardSourcePages.join('\n') : pages.slice(Math.max(0, pages.length - 3)).join('\n'))
    .split(/Thank you for taking up the test|We are glad to welcome you/i)[0]
  const tailText = (rawTail.split(/Overall result/i).pop() || rawTail)

  const cardLines = tailText
    .split(/\r?\n/)
    .map((l) => cleanLine(l))
    .filter((l) => l && !/^(Overall result|Thank you|manaslearning|support@manaslearning|Psychologist|Manasi|Manas Learning|Call us|0 10 20|\+91|\d+(\s+\d+)*)$/i.test(l))

  const weaknesses: string[] = []
  const strengths: string[] = []
  const recommendations: string[] = []

  // Detect whether labels appear AFTER items (Canva export like Shreyansh's Report .pdf) or BEFORE items (HTML print)
  const wIdx = cardLines.findIndex((l) => /^Weakness(es)?$/i.test(l))
  const sIdx = cardLines.findIndex((l) => /^Strengths?$/i.test(l))
  const tIdx = cardLines.findIndex((l) => /^Therapy recommendations?$/i.test(l))

  if (wIdx >= 0 && (sIdx > wIdx || sIdx === -1)) {
    const itemsBeforeW = cardLines.slice(0, wIdx).filter((l) => l.length > 2)
    const itemsAfterT = tIdx >= 0 ? cardLines.slice(tIdx + 1).filter((l) => l.length > 2) : []
    if (itemsBeforeW.length >= 1 && itemsAfterT.length === 0) {
      // Canva bottom-up order: [weakness items...] -> Weakness -> [strength items...] -> Strengths -> [rec items...] -> Therapy recommendation
      weaknesses.push(...itemsBeforeW)
      if (sIdx > wIdx) strengths.push(...cardLines.slice(wIdx + 1, sIdx))
      if (tIdx > sIdx && sIdx >= 0) recommendations.push(...cardLines.slice(sIdx + 1, tIdx))
    } else {
      // Standard top-down order: Weakness -> [items] -> Strengths -> [items] -> Therapy recommendation -> [items]
      const wEnd = sIdx > wIdx ? sIdx : tIdx > wIdx ? tIdx : cardLines.length
      weaknesses.push(...cardLines.slice(wIdx + 1, wEnd))
      if (sIdx >= 0) {
        const sEnd = tIdx > sIdx ? tIdx : cardLines.length
        strengths.push(...cardLines.slice(sIdx + 1, sEnd))
      }
      if (tIdx >= 0) {
        recommendations.push(...cardLines.slice(tIdx + 1))
      }
    }
  }

  const diagInfo = inferDiagnosisAndDiscipline(fullText)

  // Map domain findings -> domainScores & presentLevels
  const domainScores: ParsedKidReportSummary['domainScores'] = []
  const presentLevels: DomainBaseline[] = []
  const seenCodes = new Set<string>()

  for (const nd of narrativeDomains) {
    if (/developmental history/i.test(nd.heading)) continue
    const info = domainInfoForSection(nd.heading)
    const explicitScore = explicitScores.get(nd.heading.toLowerCase())
    const textLower = nd.text.toLowerCase()
    const looksStrong = /good|demonstrates\s+good|independent|able to identify/.test(textLower) && !/difficulty|limited|inconsistent/.test(textLower)
    const inferredScore = explicitScore ?? (looksStrong ? 72 : /severe|marked/.test(textLower) ? 30 : 42)
    const level: 'L1' | 'L2' | 'L3' | 'L4' =
      inferredScore >= 75 ? 'L3' : inferredScore >= 50 ? 'L2' : 'L1'

    domainScores.push({
      domain: nd.heading,
      domainCode: info.code,
      score: explicitScore ?? inferredScore,
      note: nd.text,
      level,
    })

    if (!seenCodes.has(info.code)) {
      seenCodes.add(info.code)
      presentLevels.push({
        domainCode: info.code,
        domainName: info.name,
        level,
        baselineNote: nd.text,
      })
    }
  }

  // Fallback domain scores if explicit scores existed without matching Report Analysis headings
  if (domainScores.length === 0) {
    for (const w of weaknesses.slice(0, 4)) {
      const dom = inferDomainFromText(w)
      if (!seenCodes.has(dom.code)) {
        seenCodes.add(dom.code)
        presentLevels.push({ domainCode: dom.code, domainName: dom.name, level: 'L1', baselineNote: w })
      }
    }
  }

  const parentPriorities = [
    ...weaknesses.slice(0, 4),
    ...recommendations.slice(0, 3),
  ].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i)

  const checklistSeeds: IEPChecklistItem[] = []
  const addSeed = (text: string, priority: 'high' | 'medium' | 'watch', prefix: string) => {
    const dom = inferDomainFromText(text)
    checklistSeeds.push({
      id: `pdf-${checklistSeeds.length + 1}-${dom.code.toLowerCase()}`,
      domainCode: dom.code,
      domainName: dom.name,
      label: `${prefix}${text}`,
      targetNote: `Extracted from uploaded Manas report for ${childName}.`,
      priority,
      checked: true,
      source: 'pdf',
      owner: dom.code === 'ADL' ? 'Parent' : 'Therapist',
    })
  }

  weaknesses.slice(0, 6).forEach((w) => addSeed(w, 'high', 'Target weakness: '))
  recommendations.slice(0, 5).forEach((r) => addSeed(r, 'medium', 'Therapy modality: '))

  const devHist = narrativeDomains.find((d) => /developmental history/i.test(d.heading))
  if (devHist && /medication|asthma|regression/i.test(devHist.text)) {
    checklistSeeds.push({
      id: `pdf-dev-watch`,
      domainCode: 'COG',
      domainName: 'Developmental & Medical History',
      label: 'Track developmental regression, asthma/inhaler safety, and current medication response',
      targetNote: devHist.text,
      priority: 'watch',
      checked: true,
      source: 'pdf',
      owner: 'Multidisciplinary Team',
    })
  }

  const assessmentSummary = [
    resultNarrative,
    devHist ? `History: ${devHist.text}` : '',
    grade ? `Grade: ${grade}${ageDisplay ? ` (${ageDisplay})` : ''}.` : '',
  ]
    .filter(Boolean)
    .join(' ')

  const tempProfile: ChildProfile = {
    childName,
    age,
    grade,
    primaryDiagnosis: diagInfo.primaryDiagnosis,
    secondaryConditions: diagInfo.secondaryConditions,
    assessmentSummary,
    parentPriorities,
    discipline: diagInfo.discipline,
    mode: 'centre',
    iepDurationWeeks: 8,
    presentLevels,
    clinicianName: 'Manas Clinical Team',
    clinicianRole: 'Developmental Specialist',
    date: new Date().toLocaleDateString('en-GB'),
  }

  const mergedChecklist = buildChecklistFromProfile(tempProfile, {
    reportType: 'manas_assessment',
    childName,
    age,
    ageDisplay,
    grade,
    testDate: testDateMatch?.[1]?.trim(),
    reportDate: reportDateMatch?.[1]?.trim(),
    primaryDiagnosis: diagInfo.primaryDiagnosis,
    secondaryConditions: diagInfo.secondaryConditions,
    discipline: diagInfo.discipline,
    assessmentSummary,
    resultNarrative: resultNarrative || assessmentSummary,
    domainScores,
    weaknesses,
    strengths,
    recommendations,
    parentPriorities,
    presentLevels,
    checklistSeeds,
    rawPageCount: pages.length,
  })

  return {
    reportType: 'manas_assessment',
    childName,
    age,
    ageDisplay,
    grade,
    testDate: testDateMatch?.[1]?.trim(),
    reportDate: reportDateMatch?.[1]?.trim(),
    primaryDiagnosis: diagInfo.primaryDiagnosis,
    secondaryConditions: diagInfo.secondaryConditions,
    discipline: diagInfo.discipline,
    assessmentSummary,
    resultNarrative: resultNarrative || assessmentSummary,
    domainScores,
    weaknesses,
    strengths,
    recommendations,
    parentPriorities,
    presentLevels,
    checklistSeeds: mergedChecklist,
    rawPageCount: pages.length,
  }
}

function parseEEGReport(pages: string[], fullText: string): ParsedKidReportSummary {
  const nameMatch = fullText.match(/Name\s*:\s*([A-Za-z .'-]{2,40}?)(?:\s+Age|\n|$)/i)
  const ageMatch = fullText.match(/Age\s*:\s*(\d{1,2})/i)
  const trainerMatch = fullText.match(/Trainer\s*:\s*([^\n\r]+?)(?:\s+Date|\n|$)/i)
  const dateMatch = fullText.match(/Date\s*:\s*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i)

  const childName = nameMatch ? nameMatch[1].trim() : 'Child'
  const age = ageMatch ? Math.max(3, Math.min(18, Number(ageMatch[1]))) : 6

  const blocks = Array.from(fullText.matchAll(/Block\s*(\d)\s+Training EEG Sites:\s*([^\n\r]+)/gi)).map(
    (m) => `Block ${m[1]} EEG Sites: ${m[2].trim()}`
  )

  const slowMatch = fullText.match(/Slow Percent EC\s+([^\n\r]+)/i)
  const assessmentSummary = [
    `TQ / QEEG Neurofeedback & Whole-Brain Training Assessment${trainerMatch ? ` (Trainer: ${trainerMatch[1].trim()})` : ''}.`,
    slowMatch ? 'Frontal/central slow-wave ratios and theta/beta balance recorded across Eyes Closed/Eyes Open baselines.' : '',
    blocks.length ? `Training Plan: ${blocks.join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join(' ')

  const recommendations = [
    'Attention & Executive Regulation training aligned with neurofeedback SMR/Beta protocol',
    'Behavioural self-regulation and sustained task engagement drills',
    ...(blocks.slice(0, 3)),
  ]

  const checklistSeeds: IEPChecklistItem[] = [
    {
      id: 'eeg-att',
      domainCode: 'ATT',
      domainName: 'Attention & Task Sustenance',
      label: 'Pair structured tabletop attention tasks with Theta/Beta self-regulation goals',
      targetNote: blocks[0] || 'Track focus stamina in 5–8 min sustained blocks.',
      priority: 'high',
      checked: true,
      source: 'pdf',
      owner: 'Therapist',
    },
    {
      id: 'eeg-beh',
      domainCode: 'BEH',
      domainName: 'Behavioural & Impulse Regulation',
      label: 'Coach calm arousal regulation and transitions before seated cognitive drills',
      targetNote: 'Coordinate session timing with neurofeedback / trainer observations.',
      priority: 'high',
      checked: true,
      source: 'pdf',
      owner: 'Therapist',
    },
    {
      id: 'eeg-watch',
      domainCode: 'COG',
      domainName: 'Clinical & QEEG Monitoring',
      label: 'Confirm absence of photic/seizure sensitivity before screen or rapid movement tasks',
      targetNote: `QEEG Date: ${dateMatch?.[1] || 'On file'}${trainerMatch ? ` · Trainer: ${trainerMatch[1].trim()}` : ''}`,
      priority: 'watch',
      checked: true,
      source: 'pdf',
      owner: 'Multidisciplinary Team',
    },
  ]

  return {
    reportType: 'eeg_training',
    childName,
    age,
    ageDisplay: `${age} Years`,
    testDate: dateMatch?.[1]?.trim(),
    primaryDiagnosis: 'Attention & Neuro-Regulation Support (QEEG Profile)',
    secondaryConditions: [],
    discipline: 'multidisciplinary',
    assessmentSummary,
    resultNarrative: assessmentSummary,
    domainScores: [
      { domain: 'Attention Regulation (QEEG)', domainCode: 'ATT', score: 48, note: assessmentSummary, level: 'L1' },
      { domain: 'Executive / SMR Pacing', domainCode: 'COG', score: 52, note: blocks.slice(0, 2).join('; ') || 'Whole-brain protocol on file', level: 'L2' },
    ],
    weaknesses: ['Elevated slow-wave / Theta-Beta attention load in baseline QEEG', 'Sustained task stamina support needed'],
    strengths: ['Completed multi-site Eyes Closed / Eyes Open QEEG calibration'],
    recommendations,
    parentPriorities: ['Improve sustained focus and impulse pausing during schoolwork', 'Coordinate therapy goals with brain training blocks'],
    presentLevels: [
      { domainCode: 'ATT', domainName: 'Attention & Task Sustenance', level: 'L1', baselineNote: assessmentSummary },
      { domainCode: 'BEH', domainName: 'Behavioural & Impulse Regulation', level: 'L2', baselineNote: 'Supports smooth transitions and seated stamina.' },
    ],
    checklistSeeds,
    rawPageCount: pages.length,
  }
}

/** Parse an uploaded assessment or clinical PDF buffer into structured Manas IEP intake data. */
export async function parseKidAssessmentPdf(buffer: Uint8Array): Promise<ParsedKidReportSummary> {
  const pdf = await getDocumentProxy(buffer)
  const { text } = await extractText(pdf, { mergePages: false })
  const pages = Array.isArray(text) ? text : [String(text || '')]
  const fullText = pages.join('\n\n')

  if (/ASSESSMENT\s+REPORT|Report Analysis|manaslearning\.com|Weakness\s*\n|Strengths\s*\n/i.test(fullText)) {
    return parseManasReport(pages, fullText)
  }

  if (/Whole-Brain Training Plan|Theta\/Beta|Head Amplitudes|T\/B ratio/i.test(fullText)) {
    return parseEEGReport(pages, fullText)
  }

  // Generic clinical report fallback
  const nameMatch = fullText.match(/(?:Child\s*Name|Name|Student)\s*:\s*([A-Za-z .'-]{2,40})/i)
  const ageMatch = fullText.match(/Age\s*:\s*(\d{1,2})/i)
  const diag = inferDiagnosisAndDiscipline(fullText)
  const childName = nameMatch ? nameMatch[1].trim() : 'Child'
  const age = ageMatch ? Math.max(3, Math.min(18, Number(ageMatch[1]))) : 6
  const snippet = fullText.replace(/\s+/g, ' ').trim().slice(0, 750)

  const tempProfile: ChildProfile = {
    childName,
    age,
    primaryDiagnosis: diag.primaryDiagnosis,
    secondaryConditions: diag.secondaryConditions,
    assessmentSummary: snippet || 'Uploaded clinical report PDF.',
    parentPriorities: ['Review uploaded assessment highlights and set 8-week SMART goals'],
    discipline: diag.discipline,
    mode: 'centre',
    iepDurationWeeks: 8,
    presentLevels: [
      {
        domainCode: 'ATT',
        domainName: 'Attention & Task Engagement',
        level: 'L1',
        baselineNote: snippet.slice(0, 220) || 'Baseline established from uploaded PDF report.',
      },
    ],
    clinicianName: 'Manas Clinical Team',
    clinicianRole: 'Developmental Specialist',
    date: new Date().toLocaleDateString('en-GB'),
  }

  return {
    reportType: 'generic_clinical',
    childName,
    age,
    primaryDiagnosis: diag.primaryDiagnosis,
    secondaryConditions: diag.secondaryConditions,
    discipline: diag.discipline,
    assessmentSummary: snippet,
    resultNarrative: snippet,
    domainScores: [],
    weaknesses: [],
    strengths: [],
    recommendations: [],
    parentPriorities: tempProfile.parentPriorities,
    presentLevels: tempProfile.presentLevels,
    checklistSeeds: buildChecklistFromProfile(tempProfile),
    rawPageCount: pages.length,
  }
}
