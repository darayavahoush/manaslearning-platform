import { requireTeam } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { parseKidAssessmentPdf } from '@/lib/iep/pdf-parser'

const MAX_PDF_BYTES = 20 * 1024 * 1024 // 20 MB

export async function POST(req: NextRequest) {
  if (!(await requireTeam(req))) return NextResponse.json({ error: 'Please sign in on the team page first.' }, { status: 401 })
  try {
    const formData = await req.formData()
    const file = formData.get('file')

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'Please select a PDF report file to upload.' }, { status: 400 })
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: 'PDF file exceeds the 20 MB upload limit.' }, { status: 400 })
    }

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      return NextResponse.json({ error: 'Only .pdf files are supported.' }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const parsed = await parseKidAssessmentPdf(new Uint8Array(arrayBuffer))

    return NextResponse.json({
      success: true,
      fileName: file.name,
      parsed,
    })
  } catch (err: unknown) {
    console.error('PDF parse failure:', err)
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Unable to parse the uploaded PDF file.',
      },
      { status: 500 }
    )
  }
}
