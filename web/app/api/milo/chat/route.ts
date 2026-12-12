import {NextRequest, NextResponse} from 'next/server'
import {createHmac, timingSafeEqual} from 'node:crypto'

// Cost guard in front of the Milo (Azure) backend.
//  - Visitors who are not logged in get FREE messages per browser session (cookie resets when the browser closes).
//  - After that Milo asks them to log in. Logged-in visitors get a higher daily cap.
//  - A per-IP daily cap is a backstop against clearing cookies (best effort: counted in memory per server instance).
// Only messages that reach the AI backend are counted: instant answers (definitions/FAQs) are answered in the browser.

const BACKEND = process.env.MILO_BACKEND_URL || 'https://vaakbot-api.nicestone-17f7dcba.eastus2.azurecontainerapps.io'
const FREE = Number(process.env.MILO_FREE_MESSAGES || 3)
const IP_DAILY_ANON = Number(process.env.MILO_IP_DAILY_ANON || 15)
const IP_DAILY_LOGGED_IN = Number(process.env.MILO_IP_DAILY_LOGGED_IN || 60)
const AUTH_COOKIES = (process.env.MILO_AUTH_COOKIES || 'token,access_token,accessToken,auth_token,jwt,session').split(',').map((s) => s.trim()).filter(Boolean)
const SECRET = process.env.MILO_COOKIE_SECRET || 'set-MILO_COOKIE_SECRET-in-netlify'
const COOKIE = 'milo_free'
const TIMEOUT_MS = 25_000

const ipDay = new Map<string, {day: string; n: number}>()

function clientIp(req: NextRequest): string {
  return (req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim()
}

function sign(n: number): string {
  return createHmac('sha256', SECRET).update(String(n)).digest('hex').slice(0, 24)
}

function readCount(raw: string | undefined): number {
  if (!raw) return 0
  const [n, sig] = raw.split('.')
  const num = Number(n)
  if (!Number.isInteger(num) || num < 0 || !sig) return 0
  const a = Buffer.from(sig)
  const b = Buffer.from(sign(num))
  return a.length === b.length && timingSafeEqual(a, b) ? num : 0
}

function ipCount(ip: string): number {
  const day = new Date().toISOString().slice(0, 10)
  const e = ipDay.get(ip)
  if (!e || e.day !== day) return 0
  return e.n
}

function ipBump(ip: string) {
  const day = new Date().toISOString().slice(0, 10)
  const e = ipDay.get(ip)
  ipDay.set(ip, e && e.day === day ? {day, n: e.n + 1} : {day, n: 1})
  if (ipDay.size > 5000) for (const k of ipDay.keys()) { if (ipDay.get(k)!.day !== day) ipDay.delete(k) }
}

const loginRequired = (loggedIn: boolean) =>
  NextResponse.json(
    {
      error: 'login_required',
      logged_in: loggedIn,
      login_url: '/login',
      message: loggedIn
        ? "You've reached today's chat limit. Please come back tomorrow, or book a free consultation and our team will help you directly."
        : "I'd love to keep chatting! Please log in to continue our conversation.",
    },
    {status: 429},
  )

export async function POST(req: NextRequest) {
  let body: {session_id?: unknown; message?: unknown; lang?: unknown}
  try { body = await req.json() } catch { return NextResponse.json({error: 'bad_request'}, {status: 400}) }

  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > 500) return NextResponse.json({error: 'bad_request'}, {status: 400})
  const session_id = typeof body.session_id === 'string' && body.session_id.length <= 64 ? body.session_id : null
  const lang = typeof body.lang === 'string' && body.lang.length <= 12 ? body.lang : null

  const loggedIn = AUTH_COOKIES.some((c) => !!req.cookies.get(c)?.value)
  const ip = clientIp(req)
  const used = readCount(req.cookies.get(COOKIE)?.value)

  if (ipCount(ip) >= (loggedIn ? IP_DAILY_LOGGED_IN : IP_DAILY_ANON)) return loginRequired(loggedIn)
  if (!loggedIn && used >= FREE) return loginRequired(false)

  let upstream: Response
  try {
    upstream = await fetch(`${BACKEND}/api/chat`, {
      method: 'POST',
      headers: {'content-type': 'application/json', 'x-forwarded-for': ip},
      body: JSON.stringify({session_id, message, lang}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    console.error('[milo] backend unreachable or timed out:', (e as Error).name, (e as Error).message)
    return NextResponse.json({error: 'timeout'}, {status: 504})
  }

  if (upstream.status === 429) return NextResponse.json({error: 'slow'}, {status: 429})
  if (!upstream.ok) {
    console.error('[milo] backend returned', upstream.status, (await upstream.text().catch(() => '')).slice(0, 300))
    return NextResponse.json({error: 'upstream'}, {status: 502})
  }

  const data = await upstream.json()
  ipBump(ip)
  const res = NextResponse.json({...data, free_remaining: loggedIn ? null : Math.max(0, FREE - used - 1), logged_in: loggedIn})
  if (!loggedIn) {
    const n = used + 1
    // No maxAge/expires: a session cookie, so the count resets when the browser is closed.
    res.cookies.set(COOKIE, `${n}.${sign(n)}`, {httpOnly: true, sameSite: 'lax', secure: true, path: '/'})
  }
  return res
}
