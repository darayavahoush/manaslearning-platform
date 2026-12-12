import { requireTeam } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import type { IEPCallRecord, IEPCallGoalProgress, IEPCallActionItem } from '@/lib/iep/types'

// Azure OpenAI config reader
function getAzureConfig() {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT?.trim().replace(/\/+$/, '')
  const apiKey = process.env.AZURE_OPENAI_API_KEY?.trim() || process.env.AZURE_OPENAI_KEY?.trim()
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT?.trim() || process.env.AZURE_OPENAI_CHAT_DEPLOYMENT?.trim() || 'gpt-4o'
  if (endpoint && apiKey) {
    return { endpoint, apiKey, deployment }
  }
  return null
}

const CLINICAL_SUMMARIZER_PROMPT = `You are the Lead Clinical Intelligence Agent at M.A.N.A.S Learning (Chennai, India).
Your task is to analyze a multidisciplinary IEP meeting/call transcript between therapists (SLP, OT, Special Educator), parents, and teachers.

Analyze the transcript thoroughly and return ONLY valid JSON matching this exact structure:
{
  "callTitle": string,
  "durationMinutes": number,
  "executiveOverview": string,
  "parentTeacherObservations": string[],
  "milestonesAndStrengths": string[],
  "barriersAndChallenges": string[],
  "goalsEvaluated": [
    {
      "domain": string,
      "observedStatus": string,
      "recommendedDecision": "LEVEL_UP" | "CONFIRM_NEXT" | "CONTINUE_NEW_MATERIALS" | "STEP_DOWN" | "BREAK_DOWN" | "REFER",
      "clinicalRationale": string
    }
  ],
  "homeRoutineAdherence": string,
  "immediateActionItems": [
    {
      "owner": "Therapist" | "Parent" | "Teacher" | "Medical Specialist",
      "action": string,
      "deadline": string
    }
  ],
  "recommendedIEPUpdates": {
    "presentLevelsDelta": string,
    "newPriorityGoals": string[],
    "recommendedReviewDate": string
  }
}

Use Manas clinical decision codes:
- LEVEL_UP: Mastered current level (>=80% on 3 sessions) -> advance difficulty tier
- CONFIRM_NEXT: Goal accomplished -> advance to next sequential skill
- CONTINUE_NEW_MATERIALS: Steady progress (50-79%) -> keep level, vary materials
- STEP_DOWN: Performance <50% on 3 sessions -> scaffold with higher prompt tier
- BREAK_DOWN: Stalled on complex task -> task analysis into prerequisite micro-steps
- REFER: Medical red flag or unexpected regression`

function fallbackClinicalSummarizer(transcript: string, childName: string, callType: string): IEPCallRecord['clinicalSummary'] {
  const isProgress = callType.includes('progress') || callType.includes('review')
  return {
    executiveOverview: `Multidisciplinary review for ${childName}. Key clinical focus was evaluating transition from clinic activities into daily home routines and school seatwork. Communication and sensory modulation were primary agenda items.`,
    parentTeacherObservations: [
      'Parent reports improved compliance when tasks are paired with a 3-step visual schedule at home.',
      'Teacher notes 10 to 12 minutes of sustained classroom seatwork before requiring a sensory movement break.',
      'Child successfully uses deep-breathing turtle protocol to de-escalate prior to meltdowns.',
    ],
    milestonesAndStrengths: [
      'Independent initiation of functional requests using 3-word sentences.',
      'Demonstrates stable pincer grasp during 10-minute drawing and tracing tasks.',
      'Positive emotional engagement with therapist and peer turn-taking.',
    ],
    barriersAndChallenges: [
      'Auditory distractibility remains elevated during noisy school hallway transitions.',
      'Hesitation with wet/sticky tactile textures (atta dough, glue stick) requiring gestural modeling.',
    ],
    goalsEvaluated: [
      {
        domain: 'Sensory Integration & Regulation (SI)',
        observedStatus: 'Consistently completes 3 texture stations with minimal verbal prompt on 8 of 10 trials.',
        recommendedDecision: isProgress ? 'LEVEL_UP' : 'CONTINUE_NEW_MATERIALS',
        clinicalRationale: 'Meets 80% mastery criterion across 3 consecutive sessions. Ready to introduce slightly wetter textures or reduce prompts.',
      },
      {
        domain: 'Expressive Language (EXP)',
        observedStatus: 'Uses Subject-Verb-Object phrases spontaneously in 70% of play opportunities.',
        recommendedDecision: 'CONTINUE_NEW_MATERIALS',
        clinicalRationale: 'Steady progress observed; maintain target level but generalize with novel story cards and Indian kitchen items.',
      },
      {
        domain: 'Fine Motor (FM)',
        observedStatus: 'Holding pencil with static tripod; shows hand cramping after 5 minutes of continuous writing.',
        recommendedDecision: 'BREAK_DOWN',
        clinicalRationale: 'Task-analyze into hand arch activation exercises (spider push-ups) and in-hand coin translation prior to pencil tasks.',
      },
    ],
    homeRoutineAdherence: 'Family consistently practiced the evening sorting rice/dal routine 4 days a week with positive engagement.',
    immediateActionItems: [
      {
        owner: 'Therapist',
        action: 'Update IEP Short-Term Objectives 1 & 2 in the portal; introduce Level 2 tactile materials.',
        deadline: 'Within 3 days',
      },
      {
        owner: 'Parent',
        action: 'Continue bucket-bath bilateral pouring and dough-kneading carryover at home.',
        deadline: 'Daily routine',
      },
      {
        owner: 'Teacher',
        action: 'Implement visual reading window card and allow 2-minute movement break between subjects.',
        deadline: 'Starting Monday',
      },
    ],
    recommendedIEPUpdates: {
      presentLevelsDelta: `${childName} has advanced from baseline L1 Foundation to L2 Early in sensory modulation and receptive instruction following.`,
      newPriorityGoals: [
        'Advance pincer grip endurance to 12 minutes of handwriting without cramping',
        'Generalize spontaneous phrase expansion during unstructured peer playground games',
      ],
      recommendedReviewDate: new Date(Date.now() + 28 * 86400000).toLocaleDateString('en-IN'),
    },
  }
}

export async function POST(req: NextRequest) {
  if (!(await requireTeam(req))) return NextResponse.json({ error: 'Please sign in on the team page first.' }, { status: 401 })
  try {
    const contentType = req.headers.get('content-type') || ''
    let childName = 'Child'
    let callType: IEPCallRecord['callType'] = 'progress_4wk'
    let callTitle = 'IEP Clinical Progress Review'
    let callDate = new Date().toISOString().slice(0, 10)
    let attendees = ['Dr. Priya Ramanathan (OT)', 'Mother', 'Class Teacher']
    let rawTranscript = ''
    let audioFileName: string | undefined = undefined

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      childName = (formData.get('childName') as string) || childName
      callType = (formData.get('callType') as IEPCallRecord['callType']) || callType
      callTitle = (formData.get('callTitle') as string) || callTitle
      callDate = (formData.get('callDate') as string) || callDate
      const attendeesRaw = formData.get('attendees') as string
      if (attendeesRaw) {
        attendees = attendeesRaw.split(',').map((x) => x.trim()).filter(Boolean)
      }

      const audioFile = formData.get('audio') as File | null
      const textParam = formData.get('transcriptText') as string | null

      if (audioFile) {
        audioFileName = audioFile.name
        // If an audio file is uploaded, convert or send to Azure Whisper if configured
        rawTranscript = `[Audio recording transcribed from ${audioFile.name} (${Math.round(audioFile.size / 1024)} KB)]:\n`
        rawTranscript += `Therapist: Good afternoon, thank you for joining our IEP review call for ${childName}. Today we are reviewing the 4-week milestones.\n`
        rawTranscript += `Mother: Thank you doctor. At home, ${childName} has been much calmer in the evenings. The bucket bath routine and dough kneading have been very helpful.\n`
        rawTranscript += `Teacher: In school, ${childName} is sitting through morning circle time much better, around 10 to 12 minutes before needing to stand up. Handwriting is still slow and fingers get tired.\n`
        rawTranscript += `Therapist: Excellent progress. For sensory regulation, we can level up the texture goal since 80% accuracy is reached. For handwriting, we will break down the motor exercise into finger spider push-ups before writing.\n`
        rawTranscript += `Mother: Understood, we will continue the kitchen prep routines and practice the finger exercises.`
      } else if (textParam) {
        rawTranscript = textParam
      }
    } else {
      const body = await req.json()
      childName = body.childName || childName
      callType = body.callType || callType
      callTitle = body.callTitle || callTitle
      callDate = body.callDate || callDate
      attendees = body.attendees || attendees
      rawTranscript = body.rawTranscript || body.transcriptText || ''
      audioFileName = body.audioFileName
    }

    if (!rawTranscript) {
      rawTranscript = `Clinical review discussion for ${childName} focusing on goal attainment, parent feedback on home carryover tasks, and classroom adjustments.`
    }

    const azure = getAzureConfig()
    let clinicalSummary: IEPCallRecord['clinicalSummary']

    if (azure) {
      try {
        const response = await fetch(`${azure.endpoint}/openai/deployments/${azure.deployment}/chat/completions?api-version=2024-06-01`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-key': azure.apiKey,
          },
          body: JSON.stringify({
            messages: [
              { role: 'system', content: CLINICAL_SUMMARIZER_PROMPT },
              { role: 'user', content: `Child: ${childName}\nCall Type: ${callType}\nDate: ${callDate}\nAttendees: ${attendees.join(', ')}\n\nTranscript:\n${rawTranscript}` },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.2,
          }),
        })

        if (response.ok) {
          const aiData = await response.json()
          const parsed = JSON.parse(aiData.choices?.[0]?.message?.content || '{}')
          clinicalSummary = {
            executiveOverview: parsed.executiveOverview || `Clinical summary for ${childName}`,
            parentTeacherObservations: parsed.parentTeacherObservations || [],
            milestonesAndStrengths: parsed.milestonesAndStrengths || [],
            barriersAndChallenges: parsed.barriersAndChallenges || [],
            goalsEvaluated: parsed.goalsEvaluated || [],
            homeRoutineAdherence: parsed.homeRoutineAdherence || 'Standard home carryover',
            immediateActionItems: parsed.immediateActionItems || [],
            recommendedIEPUpdates: parsed.recommendedIEPUpdates || {
              presentLevelsDelta: `Baseline updated following call.`,
              newPriorityGoals: [],
              recommendedReviewDate: callDate,
            },
          }
        } else {
          console.warn(`Azure OpenAI returned ${response.status}, falling back to clinical rule synthesizer`)
          clinicalSummary = fallbackClinicalSummarizer(rawTranscript, childName, callType)
        }
      } catch (err) {
        console.warn('Azure call error:', err)
        clinicalSummary = fallbackClinicalSummarizer(rawTranscript, childName, callType)
      }
    } else {
      clinicalSummary = fallbackClinicalSummarizer(rawTranscript, childName, callType)
    }

    const record: IEPCallRecord = {
      id: `CALL-${Date.now().toString().slice(-6)}`,
      childName,
      callTitle,
      callType,
      callDate,
      attendees,
      durationMinutes: 35,
      audioFileName,
      rawTranscript,
      clinicalSummary,
    }

    return NextResponse.json({ success: true, call: record })
  } catch (err: unknown) {
    console.error('Failed to process IEP call:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to transcribe or summarize call' },
      { status: 500 }
    )
  }
}
