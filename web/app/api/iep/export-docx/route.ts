import { requireTeam } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { Packer } from 'docx'
import { buildIEPWordDocument } from '@/lib/iep/docx-builder'
import type { IEPDocument, ReadySessionPlan } from '@/lib/iep/types'

export async function POST(req: NextRequest) {
  if (!(await requireTeam(req))) return NextResponse.json({ error: 'Please sign in on the team page first.' }, { status: 401 })
  try {
    const body = await req.json()
    const { iep, sessionPlan } = body as { iep: IEPDocument; sessionPlan: ReadySessionPlan }

    if (!iep || !sessionPlan) {
      return NextResponse.json({ error: 'Missing IEP or session plan payload' }, { status: 400 })
    }

    const doc = buildIEPWordDocument(iep, sessionPlan)
    const buffer = await Packer.toBuffer(doc)

    const childNameClean = (iep.profile?.childName || 'Child').replace(/[^a-zA-Z0-9_-]/g, '_')
    const filename = `MANAS_IEP_${childNameClean}_${new Date().toISOString().slice(0, 10)}.docx`

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (err: unknown) {
    console.error('Failed to export docx:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error generating Word document' },
      { status: 500 }
    )
  }
}
