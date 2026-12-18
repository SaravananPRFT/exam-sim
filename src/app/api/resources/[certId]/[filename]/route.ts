import fs from 'fs'
import path from 'path'
import { NextResponse } from 'next/server'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ certId: string; filename: string }> },
) {
  const { certId, filename } = await params

  // Sanitize: no path traversal
  const safeCertId = certId.replace(/[^a-z0-9-]/g, '')
  const safeFilename = path.basename(filename)

  const filePath = path.join(process.cwd(), 'public', 'resources', safeCertId, safeFilename)

  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const buffer = fs.readFileSync(filePath)
  const ext = path.extname(safeFilename).toLowerCase()
  const MIME: Record<string, string> = {
    '.pdf':  'application/pdf',
    '.html': 'text/html; charset=utf-8',
    '.htm':  'text/html; charset=utf-8',
    '.txt':  'text/plain; charset=utf-8',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc':  'application/msword',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }
  const contentType = MIME[ext] ?? 'application/octet-stream'
  // HTML, PDF, and plain text open inline; binary downloads get attachment disposition
  const disposition = ['.pdf', '.html', '.htm', '.txt'].includes(ext) ? 'inline' : 'attachment'

  return new Response(buffer, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `${disposition}; filename="${safeFilename}"`,
    },
  })
}
