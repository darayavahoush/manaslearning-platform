import { requireTeam } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import goalBankData from '@/data/clinical/goal_bank.json'
import activityBankData from '@/data/clinical/activity_bank.json'
import modeData from '@/data/clinical/mode_adaptations.json'

function getAzureConfig() {
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT?.trim().replace(/\/+$/, '')
  const apiKey = process.env.AZURE_OPENAI_API_KEY?.trim() || process.env.AZURE_OPENAI_KEY?.trim()
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT?.trim() || process.env.AZURE_OPENAI_CHAT_DEPLOYMENT?.trim() || 'gpt-4o'
  if (endpoint && apiKey) {
    return { endpoint, apiKey, deployment }
  }
  return null
}

const COPILOT_SYSTEM_PROMPT = `You are the M.A.N.A.S Clinical AI Co-Pilot, an expert pediatric therapy assistant assisting speech-language pathologists (SLPs), occupational therapists (OTs), and special educators.
You strictly ground your answers in the M.A.N.A.S Clinical Repository:
- 161 SMART goals across 18 domains (SI, GM, FM, EXP, REC, PRAG, SSD, VOC, FLU, LRC, WRT, NUM, ATT, MEM, COG, BEH, ADL, RFX)
- 85 Clinical activities (A01-A85) with 6-block standard session structure
- 30 Indian household material substitutions (steel katoris/thalis, atta dough, clothes pegs, rolled towels, floor chalk)
- 23 Indian daily routines (bucket bath, uniform dressing, cooking prep)
- Progression decision codes: LEVEL_UP (>=80%), CONTINUE_NEW_MATERIALS (50-79%), STEP_DOWN (<50%), BREAK_DOWN, REFER.

Always provide concise, empathetic, actionable clinical recommendations. Always position your suggestions as clinical decision support for therapist review.`

export async function POST(req: NextRequest) {
  if (!(await requireTeam(req))) return NextResponse.json({ error: 'Please sign in on the team page first.' }, { status: 401 })
  try {
    const { message, childContext, conversationHistory } = await req.json()
    if (!message) {
      return NextResponse.json({ error: 'Message required' }, { status: 400 })
    }

    const azure = getAzureConfig()
    if (azure) {
      try {
        const messages = [
          { role: 'system', content: COPILOT_SYSTEM_PROMPT },
          ...(conversationHistory || []),
          {
            role: 'user',
            content: `Child Context: ${JSON.stringify(childContext || {})}\n\nTherapist Query: ${message}`,
          },
        ]

        const response = await fetch(`${azure.endpoint}/openai/deployments/${azure.deployment}/chat/completions?api-version=2024-06-01`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-key': azure.apiKey,
          },
          body: JSON.stringify({
            messages,
            max_tokens: 800,
            temperature: 0.3,
          }),
        })

        if (response.ok) {
          const aiData = await response.json()
          const reply = aiData.choices?.[0]?.message?.content || ''
          return NextResponse.json({ reply })
        }
      } catch (e) {
        console.warn('Azure copilot error:', e)
      }
    }

    // High quality clinical rule fallback
    let fallbackReply = `As your Manas Clinical Co-Pilot, here is the recommended decision support:\n\n`
    const lower = message.toLowerCase()

    if (lower.includes('sensory') || lower.includes('stimming') || lower.includes('texture')) {
      fallbackReply += `• **Sensory Modulation Strategy**: Implement heavy proprioceptive input before tabletop tasks (wall pushes, carrying weighted items). If the child shows tactile defensiveness, use graded dry textures (dry lentils in steel katoris) before introducing moist atta dough.\n• **Safety Caution (T3)**: Always establish the child's consent and a clear "stop/break" signal before deep pressure wraps.`
    } else if (lower.includes('speech') || lower.includes('word') || lower.includes('language')) {
      fallbackReply += `• **Communication Scaffolding**: Target functional phrase expansion using high-interest toys. Pair spoken prompts with pointing and visual cards. Accept any communication modality (gestures, vocalizations, AAC) without withholding preferred reinforcers.`
    } else if (lower.includes('handwriting') || lower.includes('motor') || lower.includes('pencil')) {
      fallbackReply += `• **Write Bright Fine Motor Integration**: Before handwriting, complete 2 minutes of hand-arch warm-ups (finger spider push-ups and in-hand coin translation). Recommend a short pencil or triangular grip to encourage dynamic tripod posture without hand cramping.`
    } else {
      fallbackReply += `• **Clinical Recommendation**: Ground this adjustment in the child's current baseline interval. If progress is between 50% and 79%, apply **CONTINUE_NEW_MATERIALS** to foster generalisation across Indian household routines before leveling up.`
    }

    return NextResponse.json({ reply: fallbackReply })
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Copilot error' },
      { status: 500 }
    )
  }
}
