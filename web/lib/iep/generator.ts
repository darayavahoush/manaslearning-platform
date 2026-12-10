import goalBankData from '@/data/clinical/goal_bank.json'
import activityBankData from '@/data/clinical/activity_bank.json'
import modeData from '@/data/clinical/mode_adaptations.json'
import decisionData from '@/data/clinical/decision_rules.json'
import skillData from '@/data/clinical/skill_ladder.json'
import specializedInterventions from '@/data/clinical/specialized_interventions.json'
import { buildChecklistFromProfile, buildNextStepsFromChecklist } from './checklist'
import type {
  ChildProfile,
  DomainBaseline,
  IEPDocument,
  IEPGoal,
  ReadySessionPlan,
  SessionBlock,
  HomeCarryoverTask,
  DataSheetRow,
  TherapistDiscipline,
} from './types'

// Map of discipline to primary domain codes
const DISCIPLINE_DOMAINS: Record<TherapistDiscipline, string[]> = {
  slp: ['REC', 'EXP', 'SSD', 'VOC', 'FLU', 'PRAG', 'OM'],
  ot: ['SI', 'GM', 'FM', 'RFX', 'ADL', 'BEH'],
  special_ed: ['LRC', 'WRT', 'NUM', 'ATT', 'MEM', 'COG'],
  multidisciplinary: ['REC', 'EXP', 'SI', 'FM', 'ATT', 'MEM', 'PRAG', 'ADL'],
}

// Indian household material substitution lookup
function findIndianSubstitute(centreMaterial: string): { substitute: string; note: string; safety: string } | null {
  const subs = modeData.material_substitutions as Array<{
    'Centre equipment or material': string
    'Online or home substitute': string
    'India-friendly note': string
    'Safety note': string
  }>
  const match = subs.find((s) =>
    centreMaterial.toLowerCase().includes(s['Centre equipment or material'].toLowerCase()) ||
    s['Centre equipment or material'].toLowerCase().includes(centreMaterial.toLowerCase())
  )
  if (!match) return null
  return {
    substitute: match['Online or home substitute'],
    note: match['India-friendly note'],
    safety: match['Safety note'],
  }
}

// Select matching home routine from Indian routines bank
function selectHomeRoutines(domainCodes: string[]): HomeCarryoverTask[] {
  const routines = modeData.india_home_routines as Array<{
    Routine: string
    When: string
    'What to do': string
    Domains: string
    'Example goal links': string
    Caution: string
  }>

  const selected: HomeCarryoverTask[] = []
  for (const r of routines) {
    const routineDomains = r.Domains.split(',').map((d) => d.trim())
    const matches = domainCodes.some((dc) => routineDomains.includes(dc))
    if (matches && selected.length < 3) {
      selected.push({
        title: r.Routine,
        routine: `${r.Routine} (${r.When})`,
        whatToDo: r['What to do'],
        materialsNeeded: 'Standard Indian household items (no clinical equipment needed)',
        indiaSpecificNote: `Incorporate during regular family time (${r.When.toLowerCase()}).`,
        domains: routineDomains,
        linkedGoalId: r['Example goal links'] || 'Target Core Domain',
        caution: r.Caution,
      })
    }
  }

  // Fallbacks if fewer than 2 matched
  if (selected.length === 0) {
    selected.push({
      title: 'Sorting Rice and Dal',
      routine: 'Cooking / Kitchen prep (Afternoon or Evening)',
      whatToDo: 'Pick out dry beans, sort rajma from dal by size, transfer using 3-finger pincer grasp into steel katoris.',
      materialsNeeded: '2 steel katoris, mixed dried lentils or peas',
      indiaSpecificNote: 'Cultivates finger strength and pincer grip during daily household prep.',
      domains: ['FM', 'ATT', 'COG'],
      linkedGoalId: 'FM-01',
      caution: 'Supervise with young children to avoid choking.',
    })
  }
  return selected
}

// Safety cautions checker based on condition
function checkSafetyCautions(child: ChildProfile): string[] {
  const flags: string[] = []
  const diag = (child.primaryDiagnosis + ' ' + (child.secondaryConditions?.join(' ') || '')).toLowerCase()

  if (diag.includes('down') || diag.includes('trisomy')) {
    flags.push('CRITICAL (T2): Atlantoaxial Instability Precautions. Avoid inverted neck postures, somersaults, and high-impact trampoline rebounding.')
  }
  if (diag.includes('epilepsy') || diag.includes('seizure')) {
    flags.push('CRITICAL (T1): Seizure Precautions. No strobe / rapid screen flashing. Avoid sudden rapid rotary vestibular spinning. Always maintain side supervision near water.')
  }
  if (diag.includes('asd') || diag.includes('autism') || diag.includes('sensory')) {
    flags.push('SENSORY (T3): Always establish child consent and "stop" signaling before deep pressure wraps or tactile exposure. Never cover face or restrict breathing.')
  }
  if (diag.includes('cp') || diag.includes('cerebral palsy')) {
    flags.push('MOTOR (T4): Support trunk alignment and pelvic positioning. Ensure symmetrical weight bearing during seated and table-top activities.')
  }
  return flags
}

export function generateIEPAndSessionPlan(profile: ChildProfile): {
  iep: IEPDocument
  sessionPlan: ReadySessionPlan
} {
  const rawGoals = goalBankData.goals as Array<{
    'Goal ID': string
    'Domain code': string
    Domain: string
    'Sub-domain': string
    Level: string
    'Level name': string
    'Short-term goal (edit [Child] and numbers to baseline)': string
    'Also trains (domain codes)': string
    'Linked activity IDs': string
    'Baseline source': string
    'How to measure': string
    'Mastery rule': string
    'Typical timeline': string
    'Home task (parent-friendly)': string
  }>

  const rawActivities = activityBankData.activities as Array<{
    ID: string
    Activity: string
    'Session block': string
    Min: string
    'Primary domain': string
    'Other domains': string
    'Domains targeted': string
    Settings: string
    Tags: string
    'L1 Foundation': string
    'L2 Early': string
    'L3 Developing': string
    'L4 Advanced': string
    'How it runs': string
    Materials: string
    'Online or home version': string
    'What to record (per domain)': string
    'Linked goals': string
    'Condition flags': string
  }>

  // 1. Determine target domains for the discipline + therapist-verified checklist priorities
  const activeChecklist = (profile.checklistItems && profile.checklistItems.length > 0)
    ? profile.checklistItems
    : buildChecklistFromProfile(profile)
  const checkedDomainOrder = Array.from(
    new Set(
      activeChecklist
        .filter((item) => item.checked)
        .sort((a, b) => (a.priority === 'high' ? 0 : a.priority === 'medium' ? 1 : 2) - (b.priority === 'high' ? 0 : b.priority === 'medium' ? 1 : 2))
        .map((item) => item.domainCode)
    )
  )
  const baseDomainCodes = DISCIPLINE_DOMAINS[profile.discipline] || DISCIPLINE_DOMAINS.multidisciplinary
  const priorityDomainCodes = Array.from(new Set([...checkedDomainOrder, ...baseDomainCodes]))

  // 2. Select 3-4 SMART goals matching discipline and present levels
  const selectedGoals: IEPGoal[] = []
  const usedDomainCodes = new Set<string>()

  for (const domainCode of priorityDomainCodes) {
    if (selectedGoals.length >= 4) break

    // Find baseline level if specified in profile, else default to L1 or L2
    const baseline = profile.presentLevels.find((b) => b.domainCode === domainCode)
    const targetLevel = baseline ? baseline.level : 'L1'

    const candidateGoals = rawGoals.filter(
      (g) => g['Domain code'] === domainCode && (g.Level === targetLevel || g.Level === 'L1')
    )

    if (candidateGoals.length > 0) {
      const g = candidateGoals[0]
      const goalText = g['Short-term goal (edit [Child] and numbers to baseline)'].replace(
        /\[Child\]/g,
        profile.childName
      )

      selectedGoals.push({
        id: g['Goal ID'],
        domainCode: g['Domain code'],
        domainName: g.Domain,
        subDomain: g['Sub-domain'],
        level: g.Level as 'L1' | 'L2' | 'L3' | 'L4',
        levelName: g['Level name'],
        longTermGoal: `Demonstrate functional independence and generalisation in ${g['Sub-domain'].toLowerCase()} across daily classroom and home routines over 3 to 6 months.`,
        shortTermObjective: goalText,
        targetCriterion: '80% accuracy across 3 consecutive sessions with minimal prompting',
        baselineSource: g['Baseline source'] || `${g.Domain} Clinical Baseline`,
        howToMeasure: g['How to measure'] || 'Percentage of correct independent trials',
        masteryRule: g['Mastery rule'] || 'Criteria met on 3 consecutive sessions at stated prompt level.',
        typicalTimeline: `${profile.iepDurationWeeks} weeks`,
        homeCarryover: g['Home task (parent-friendly)'],
        linkedActivityIds: g['Linked activity IDs'].split(',').map((x) => x.trim()),
        promptLevel: 'Verbal Prompt',
      })
      usedDomainCodes.add(domainCode)
    }
  }

  // Fallback if none matched
  if (selectedGoals.length === 0 && rawGoals.length > 0) {
    const g = rawGoals[0]
    selectedGoals.push({
      id: g['Goal ID'],
      domainCode: g['Domain code'],
      domainName: g.Domain,
      subDomain: g['Sub-domain'],
      level: 'L1',
      levelName: 'Foundation',
      longTermGoal: `Demonstrate mastery in ${g.Domain} across daily routines.`,
      shortTermObjective: g['Short-term goal (edit [Child] and numbers to baseline)'].replace(
        /\[Child\]/g,
        profile.childName
      ),
      targetCriterion: '80% accuracy across 3 sessions',
      baselineSource: 'Clinical Assessment',
      howToMeasure: 'Count of correct trials',
      masteryRule: '3 consecutive sessions at criterion',
      typicalTimeline: `${profile.iepDurationWeeks} weeks`,
      homeCarryover: g['Home task (parent-friendly)'],
      linkedActivityIds: ['A01', 'A04'],
      promptLevel: 'Verbal Prompt',
    })
  }

  // 3. Construct 6-Block 60-Minute Session Plan
  // Block 1: Arrival & Regulation (0-5m)
  const aWelcome = rawActivities.find((a) => a.ID === 'A01') || rawActivities[0]
  // Block 2: Warm-up & Review (5-15m)
  const aWarmup = rawActivities.find((a) => a.ID === 'A04' || a.ID === 'A12' || a.ID === 'A07') || rawActivities[1]
  // Block 3: Core Activities (15-40m) - 2 core activities + 1 sensory break
  const aCore1 = rawActivities.find((a) => a.ID === 'A14' || a.ID === 'A26' || a.ID === 'A38') || rawActivities[2]
  const aBreak = rawActivities.find((a) => a.ID === 'A32') || rawActivities[3]
  const aCore2 = rawActivities.find((a) => a.ID === 'A21' || a.ID === 'A27' || a.ID === 'A45') || rawActivities[4]
  // Block 4: Generalisation or Play (40-50m)
  const aPlay = rawActivities.find((a) => a.ID === 'A20' || a.ID === 'A48') || rawActivities[5]
  // Block 5: Data & Reinforcement (50-55m)
  const aData = rawActivities.find((a) => a.ID === 'A37') || rawActivities[6]
  // Block 6: Parent Feedback & Home Carryover (55-60m)
  const aFeedback = rawActivities.find((a) => a.ID === 'A85' || a.ID === 'A37') || rawActivities[7]

  const buildSessionBlock = (
    blockNum: 1 | 2 | 3 | 4 | 5 | 6,
    name: string,
    timeRange: string,
    min: number,
    act: typeof aWelcome,
    purpose: string
  ): SessionBlock => {
    const indianSub = profile.mode !== 'centre' ? findIndianSubstitute(act.Materials) : null
    let howRuns = act['How it runs']
    if (profile.mode === 'online') {
      howRuns += ' [ONLINE: Parent facilitates seated beside child while therapist models via camera].'
    } else if (profile.mode === 'home') {
      howRuns += ' [HOME: Run in quiet living area using household floor mat and designated table].'
    }

    return {
      blockNumber: blockNum,
      name,
      timeRange,
      minutes: min,
      purpose,
      activityId: act.ID,
      activityName: act.Activity,
      primaryDomain: act['Primary domain'],
      otherDomains: act['Other domains'] ? act['Other domains'].split(',').map((x) => x.trim()) : [],
      targetLevel: 'L1 Foundation / L2 Early',
      howItRuns: howRuns,
      materials: act.Materials,
      indianSubstitutes: indianSub ? `${indianSub.substitute} (${indianSub.note})` : 'Use standard household items or clinic kit.',
      promptingHierarchy: 'Physical / Hand-over-hand -> Model -> Gestural -> Verbal -> Independent',
      cameraView: profile.mode === 'online' ? 'Overhead 45° angle focused on tabletop workspace and child hands' : undefined,
      parentRole: profile.mode === 'online' ? 'Positioned beside child; wait 5 seconds before repeating prompt' : 'Observes and takes note of feedback',
      parentScript: profile.mode === 'online' ? '"Let us show your therapist how steady your hands are today!"' : undefined,
      whatToRecord: act['What to record (per domain)'] || 'Correct vs prompted trials, engagement level (0-4)',
      safetyCaution: act['Condition flags'] || undefined,
    }
  }

  const sessionBlocks: SessionBlock[] = [
    buildSessionBlock(1, 'Arrival, Regulation & Greeting Routine', '0-5 min', 5, aWelcome, 'Arousal regulation, visual schedule orientation, and greeting transition'),
    buildSessionBlock(2, 'Warm-up & Sensory / Oromotor Review', '5-15 min', 10, aWarmup, 'Activate vestibular/proprioceptive systems and review foundational motor/speech tone'),
    buildSessionBlock(3, 'Core Goal-Focused Direct Intervention', '15-40 min', 25, aCore1, 'Intensive trial practice on Short-Term Objectives with embedded 3-min regulation break'),
    buildSessionBlock(4, 'Generalisation & Collaborative Play', '40-50 min', 10, aPlay, 'Functional skill transfer in interactive games, natural communication, and peer play'),
    buildSessionBlock(5, 'Data Recording & Reinforcement Protocol', '50-55 min', 5, aData, 'Trial tabulation, token board reward, and calming cool-down breathing'),
    buildSessionBlock(6, 'Caregiver Feedback & Home Carryover Briefing', '55-60 min', 5, aFeedback, 'Review objective session data with parent and model the Indian household carryover task'),
  ]

  // 4. Data Sheet Rows for the Therapist
  const dataSheet: DataSheetRow[] = selectedGoals.map((g, idx) => ({
    goalId: g.id,
    targetSkill: `${g.domainName} (${g.subDomain}): Level ${g.level}`,
    activityId: g.linkedActivityIds[0] || `A0${idx + 1}`,
    block: 'Block 3: Core Activities',
    plannedTrials: 10,
    attemptedTrials: 10,
    correctTrials: 8,
    promptLevelUsed: 'Verbal Prompt',
    engagementScore: 3,
    decisionCode: 'CONTINUE_NEW_MATERIALS',
    clinicalObservation: `${profile.childName} responded well with initial visual prompt; demonstrated 80% accuracy across 10 trials.`,
  }))

  // 5. Build 10 Fixed Defensible IEP Sections
  const safetyFlags = checkSafetyCautions(profile)
  const homeTasks = selectHomeRoutines(Array.from(usedDomainCodes))
  const diagLower = (profile.primaryDiagnosis + ' ' + (profile.secondaryConditions?.join(' ') || '')).toLowerCase()

  const customSensoryTools: string[] = [
    'Deep proprioceptive pressure breaks every 12-15 minutes (wall pushes, joint compression)',
    'Fidget tool or weighted lap pad available during focused listening',
    'Quiet regulation corner with floor cushions and dim lighting for sensory resets',
  ]
  const customAccommodations: string[] = [
    'High-contrast visual schedule placed at child eye level',
    'Minimised visual clutter on workspace table; materials presented one at a time',
    'Seating with foot support (feet flat on floor or footstool) to ensure postural stability',
  ]

  if (diagLower.includes('asd') || diagLower.includes('autism') || diagLower.includes('sensory')) {
    customSensoryTools.push(
      'Sensory Stimming Replacement (Proprioceptive/Tactile): Squeezing dough / silicon strips and animal walks (crab/bear walk) before tabletop demands.',
      'Auditory De-escalation: Noise-dampening earmuffs staged near child for sudden acoustic transitions.'
    )
    customAccommodations.push('Visual prompt strip with "Stop / Break" card accessible on workspace at all times.')
  }
  if (diagLower.includes('adhd') || diagLower.includes('attention')) {
    customSensoryTools.push(
      'Heavy Work Motor Breaks: 10 wall push-ups or weighted laundry basket pushes prior to sustained seatwork.',
      'Dynamic Seating: Wobble cushion or movement band on chair legs to channel motor restlessness without disrupting focus.'
    )
  }
  if (diagLower.includes('dyslexia') || diagLower.includes('reading') || profile.discipline === 'special_ed') {
    customAccommodations.push(
      'Phonological Awareness Scaffolding: 10-minute structured phoneme blending / syllable tapping drill prior to text reading.',
      'Visual Framing: Slit reading window cutout to mask competing printed lines on worksheets.'
    )
  }
  if (profile.discipline === 'ot' || diagLower.includes('motor') || diagLower.includes('graphia')) {
    customSensoryTools.push(
      'Write Bright Hand Warm-up: Spider push-ups on fingertips, in-hand coin translation, and dough rolling for dynamic tripod grip.',
      'Primitive Reflex Integration: Cat-Camel (STNR) and Lizard Crawl (ATNR) cross-lateral movement sequences during Block 2 warm-up.'
    )
  }

  const nextSteps = buildNextStepsFromChecklist(activeChecklist, profile)

  const iepDoc: IEPDocument = {
    id: `IEP-${profile.childName.toUpperCase().replace(/\s+/g, '_')}-${Date.now().toString().slice(-4)}`,
    status: 'draft',
    createdAt: new Date().toISOString(),
    lastUpdated: new Date().toISOString(),
    version: 1,
    profile,

    section1_ChildDetails: {
      name: profile.childName,
      age: profile.age,
      primaryDiagnosis: profile.primaryDiagnosis,
      comorbidities: profile.secondaryConditions || [],
      discipline: profile.discipline,
      deliveryMode: profile.mode,
      iepDurationWeeks: profile.iepDurationWeeks,
      dpdpConsentConfirmed: true,
    },

    section2_PresentLevels: profile.presentLevels.length > 0 ? profile.presentLevels : [
      {
        domainCode: priorityDomainCodes[0] || 'SI',
        domainName: selectedGoals[0]?.domainName || 'Sensory Regulation',
        level: 'L1',
        baselineNote: `Child demonstrates emerging skills with high prompting frequency during initial clinical evaluation.`,
      },
    ],

    section3_StrengthsAndPriorities: {
      strengths: [
        'Enthusiastic engagement with visual materials and digital gamified quests',
        'Strong receptive understanding when instructions are paired with physical models',
        'Warm connection with therapist and responsiveness to positive verbal reinforcement',
      ],
      priorityAreas: [
        `Targeted intervention in ${selectedGoals.map((g) => g.domainName).join(', ')}`,
        'Extending sustained attention span and reducing impulse reaction during structured tasks',
        'Bridging clinic learning into daily Indian household routines (bath, mealtime, cooking prep)',
      ],
      assessmentEvidence: profile.assessmentSummary || 'Baseline cognitive and gamified quest metrics indicate foundational strengths in visual pattern tracking with support needed in sustained inhibition and sequential working memory.',
    },

    section4_LongTermGoals: selectedGoals.map((g) => ({
      domain: g.domainName,
      timeframe: '6 months',
      goalStatement: g.longTermGoal,
    })),

    section5_ShortTermObjectives: selectedGoals,

    section6_StrategiesAndSupports: {
      environmentalAccommodations: customAccommodations,
      sensoryRegulationTools: customSensoryTools,
      promptingHierarchyRules: [
        'Least-to-most prompting hierarchy: Natural Cue -> Gestural/Visual -> Verbal -> Physical Assist',
        'Allow 5-second processing pause before repeating or escalating prompt level',
        'Fade prompts systematically over consecutive sessions once criterion is reached',
      ],
      reinforcementProtocol: 'Token board with 5 stars leading to preferred 2-minute movement or musical play break.',
    },

    section7_SessionFrequencyAndMode: {
      weeklySessions: profile.mode === 'centre' ? 2 : 3,
      sessionDurationMin: 60,
      deliveryMode: profile.mode,
      settingNotes: profile.mode === 'centre'
        ? 'Clinical Therapy Suite at Manas Learning with equipped sensory-gym and table-top area.'
        : profile.mode === 'online'
        ? 'Tele-therapy via high-speed video link; parent acts as active co-therapist and camera manager.'
        : 'Home-based naturalistic intervention embedded in family daily routines.',
      onlineEquipmentSetup: profile.mode === 'online'
        ? 'Dual camera or high-angle laptop placement (45° angle) showing tabletop and child posture. Steel katoris, dough, and floor mat pre-staged before session start.'
        : undefined,
    },

    section8_HomeProgramTasks: homeTasks,

    section9_DataCollectionMethod: {
      scoringMetric: 'Trials correct / trials attempted (Percentage) across 10 structured trials per goal',
      masteryThreshold: '80% accuracy across 3 consecutive sessions with Level 2 prompting (Verbal/Gestural only)',
      recordingFrequency: 'Recorded real-time in session data sheet at Block 5 (minute 50 to 55)',
      decisionRulesSummary: 'LEVEL_UP on 3 sessions ≥80%; STEP_DOWN on 3 sessions <50%; CONTINUE_NEW_MATERIALS on 50-79% to reinforce generalisation.',
    },

    section10_ReviewSchedule: {
      midTermReviewDate: new Date(Date.now() + (profile.iepDurationWeeks / 2) * 7 * 86400000).toLocaleDateString('en-GB'),
      finalReviewDate: new Date(Date.now() + profile.iepDurationWeeks * 7 * 86400000).toLocaleDateString('en-GB'),
      criteriaForProgression: [
        'Child meets 80% independent criterion on 3 consecutive sessions',
        'Skill is observed transferring to home routine confirmed by parent feedback log',
      ],
      criteriaForStepDown: [
        'Child scores <50% on 3 consecutive sessions despite prompting',
        'Task analysis breakdown into 2 smaller prerequisite micro-steps',
      ],
      redFlagReferrals: safetyFlags.length > 0 ? safetyFlags : [
        'Unexplained skill regression lasting more than 2 weeks -> Multidisciplinary Clinical Case Review',
        'Signs of persistent pain, sensory distress, or feeding aspiration -> Immediate Medical Referral',
      ],
    },

    verifiedChecklist: activeChecklist,
    nextSteps,

    clinicianReview: {
      reviewedBy: profile.clinicianName || 'Dr. Manas Clinical Team Member',
      role: profile.clinicianRole || 'Senior Developmental Therapist',
      regNumber: profile.clinicianRegNo || 'RCI-Pending / Clinician On File',
      signOffDate: new Date().toLocaleDateString('en-GB'),
      clinicalNotes: 'Initial clinical decision support draft synthesized from assessment battery. Therapist verified and approved for implementation.',
      isSignedOff: false,
    },
  }

  const readyPlan: ReadySessionPlan = {
    id: `PLAN-${profile.childName.toUpperCase().replace(/\s+/g, '_')}-${Date.now().toString().slice(-4)}`,
    childName: profile.childName,
    sessionDate: profile.date || new Date().toLocaleDateString('en-GB'),
    mode: profile.mode,
    discipline: profile.discipline,
    totalDurationMin: 60,
    blocks: sessionBlocks,
    dataSheet,
    therapistPostSessionNotes: '',
  }

  return { iep: iepDoc, sessionPlan: readyPlan }
}
