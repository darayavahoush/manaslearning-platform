export type TherapistDiscipline = 'slp' | 'ot' | 'special_ed' | 'multidisciplinary'
export type SessionMode = 'centre' | 'online' | 'home'
export type ChildCondition =
  | 'adhd'
  | 'asd'
  | 'dyslexia'
  | 'gdd'
  | 'cp'
  | 'down_syndrome'
  | 'dcd'
  | 'speech_sound'
  | 'other'

export interface DomainBaseline {
  domainCode: string
  domainName: string
  level: 'L1' | 'L2' | 'L3' | 'L4'
  baselineNote: string
  observedAnchor?: string
}

export interface IEPChecklistItem {
  id: string
  domainCode: string
  domainName: string
  label: string
  targetNote: string
  priority: 'high' | 'medium' | 'watch'
  checked: boolean
  source: 'pdf' | 'assessment' | 'therapist'
  owner: 'Therapist' | 'Parent' | 'Teacher' | 'Multidisciplinary Team'
}

export interface IEPNextStep {
  id: string
  timeframe: 'Immediate (Week 1)' | 'Short-Term (Weeks 2–4)' | 'Home & School Carryover' | 'Review & Referral'
  owner: 'Therapist' | 'Parent' | 'Teacher' | 'Multidisciplinary Team'
  action: string
  rationale: string
  linkedChecklistId?: string
}

export interface ParsedKidReportSummary {
  reportType: 'manas_assessment' | 'eeg_training' | 'generic_clinical'
  childName: string
  age: number
  ageDisplay?: string
  grade?: string
  gender?: string
  testDate?: string
  reportDate?: string
  timeTaken?: string
  primaryDiagnosis: string
  secondaryConditions: string[]
  discipline: TherapistDiscipline
  assessmentSummary: string
  resultNarrative: string
  domainScores: Array<{
    domain: string
    domainCode: string
    score?: number
    note: string
    level: 'L1' | 'L2' | 'L3' | 'L4'
  }>
  weaknesses: string[]
  strengths: string[]
  recommendations: string[]
  parentPriorities: string[]
  presentLevels: DomainBaseline[]
  checklistSeeds: IEPChecklistItem[]
  rawPageCount: number
}

export interface ChildProfile {
  childName: string
  age: number
  grade?: string
  gender?: string
  primaryDiagnosis: string
  secondaryConditions?: string[]
  assessmentSummary: string
  parentPriorities: string[]
  discipline: TherapistDiscipline
  mode: SessionMode
  iepDurationWeeks: 4 | 8 | 12
  presentLevels: DomainBaseline[]
  checklistItems?: IEPChecklistItem[]
  clinicianName: string
  clinicianRole: string
  clinicianRegNo?: string
  date: string
}

export interface IEPGoal {
  id: string
  domainCode: string
  domainName: string
  subDomain: string
  level: 'L1' | 'L2' | 'L3' | 'L4'
  levelName: string
  longTermGoal: string
  shortTermObjective: string
  targetCriterion: string
  baselineSource: string
  howToMeasure: string
  masteryRule: string
  typicalTimeline: string
  homeCarryover: string
  linkedActivityIds: string[]
  promptLevel: 'Independent' | 'Verbal Prompt' | 'Gestural / Visual' | 'Hand-over-hand / Physical'
}

export interface SessionBlock {
  blockNumber: 1 | 2 | 3 | 4 | 5 | 6
  name: string
  timeRange: string
  minutes: number
  purpose: string
  activityId: string
  activityName: string
  primaryDomain: string
  otherDomains: string[]
  targetLevel: string
  howItRuns: string
  materials: string
  indianSubstitutes?: string
  promptingHierarchy: string
  cameraView?: string
  parentRole?: string
  parentScript?: string
  whatToRecord: string
  safetyCaution?: string
}

export interface HomeCarryoverTask {
  title: string
  routine: string
  whatToDo: string
  materialsNeeded: string
  indiaSpecificNote: string
  domains: string[]
  linkedGoalId: string
  caution?: string
}

export interface DataSheetRow {
  goalId: string
  targetSkill: string
  activityId: string
  block: string
  plannedTrials: number
  attemptedTrials: number
  correctTrials: number
  promptLevelUsed: string
  engagementScore: 0 | 1 | 2 | 3 | 4 // 0: Refusal, 1: Minimal, 2: Moderate, 3: Active, 4: Enthusiastic
  decisionCode?: 'LEVEL_UP' | 'CONFIRM_NEXT' | 'CONTINUE_NEW_MATERIALS' | 'STEP_DOWN' | 'BREAK_DOWN' | 'REFER'
  clinicalObservation: string
}

export interface IEPDocument {
  id: string
  status: 'draft' | 'reviewed' | 'signed_off'
  createdAt: string
  lastUpdated: string
  version: number
  profile: ChildProfile

  // 10 Fixed Defensible IEP Sections
  section1_ChildDetails: {
    name: string
    age: number
    primaryDiagnosis: string
    comorbidities: string[]
    discipline: TherapistDiscipline
    deliveryMode: SessionMode
    iepDurationWeeks: number
    dpdpConsentConfirmed: boolean
  }
  section2_PresentLevels: DomainBaseline[]
  section3_StrengthsAndPriorities: {
    strengths: string[]
    priorityAreas: string[]
    assessmentEvidence: string
  }
  section4_LongTermGoals: Array<{
    domain: string
    timeframe: '3 months' | '6 months'
    goalStatement: string
  }>
  section5_ShortTermObjectives: IEPGoal[]
  section6_StrategiesAndSupports: {
    environmentalAccommodations: string[]
    sensoryRegulationTools: string[]
    promptingHierarchyRules: string[]
    reinforcementProtocol: string
  }
  section7_SessionFrequencyAndMode: {
    weeklySessions: number
    sessionDurationMin: number
    deliveryMode: SessionMode
    settingNotes: string
    onlineEquipmentSetup?: string
  }
  section8_HomeProgramTasks: HomeCarryoverTask[]
  section9_DataCollectionMethod: {
    scoringMetric: string
    masteryThreshold: string
    recordingFrequency: string
    decisionRulesSummary: string
  }
  section10_ReviewSchedule: {
    midTermReviewDate: string
    finalReviewDate: string
    criteriaForProgression: string[]
    criteriaForStepDown: string[]
    redFlagReferrals: string[]
  }

  // Therapist-curated Checklist & Next Steps (optional, attached when reviewed/customized)
  verifiedChecklist?: IEPChecklistItem[]
  nextSteps?: IEPNextStep[]

  // Mandatory Clinical Sign-off block
  clinicianReview: {
    reviewedBy: string
    role: string
    regNumber: string
    signOffDate: string
    clinicalNotes: string
    isSignedOff: boolean
  }
}

export interface ReadySessionPlan {
  id: string
  childName: string
  sessionDate: string
  mode: SessionMode
  discipline: TherapistDiscipline
  totalDurationMin: 60
  blocks: SessionBlock[]
  dataSheet: DataSheetRow[]
  therapistPostSessionNotes: string
}

export interface IEPCallGoalProgress {
  goalId?: string
  domain: string
  observedStatus: string
  recommendedDecision: 'LEVEL_UP' | 'CONFIRM_NEXT' | 'CONTINUE_NEW_MATERIALS' | 'STEP_DOWN' | 'BREAK_DOWN' | 'REFER'
  clinicalRationale: string
}

export interface IEPCallActionItem {
  owner: 'Therapist' | 'Parent' | 'Teacher' | 'Medical Specialist'
  action: string
  deadline: string
}

export interface IEPCallRecord {
  id: string
  childName: string
  callTitle: string
  callType: 'intake' | 'progress_4wk' | 'term_review' | 'school_conference' | 'multidisciplinary'
  callDate: string
  attendees: string[]
  durationMinutes: number
  audioFileName?: string
  rawTranscript: string
  clinicalSummary: {
    executiveOverview: string
    parentTeacherObservations: string[]
    milestonesAndStrengths: string[]
    barriersAndChallenges: string[]
    goalsEvaluated: IEPCallGoalProgress[]
    homeRoutineAdherence: string
    immediateActionItems: IEPCallActionItem[]
    recommendedIEPUpdates: {
      presentLevelsDelta: string
      newPriorityGoals: string[]
      recommendedReviewDate: string
    }
  }
}
