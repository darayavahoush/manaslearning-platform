import {NextRequest, NextResponse} from 'next/server'
import {MILO_SNIPPET} from './lib/milo-snippet'
import {SITE_PATCH} from './lib/site-patch'

// Official release mode: reverse-proxies www.manaslearning.com for every path except:
// 1) Milo chatbot (/milo, /api/milo, widget injected on live pages)
// 2) Vaaksudhi & Vaakify cards below Phonics Jungle (/decor/apps-patch.js)
// 3) Dyslexia-only In Their World (/experience, redirected from /experience-what-they-feel)
const LIVE = process.env.LIVE_ORIGIN || 'https://www.manaslearning.com'

// Paths served by this Next app itself. Everything else comes directly from www.manaslearning.com.
const OWN = [
  '/milo', '/experience',
  '/api/milo', '/api/i18n', '/sounds',
  '/web-static', '/logo.png', '/decor', '/favicon.ico', '/_next/static/immutable',
  '/_next/webpack-hmr', '/__nextjs',
]
const owns = (p: string) => {
  if (OWN.some((o) => p === o || p.startsWith(o + '/'))) return true
  return false
}

const SKIP_REQ = ['host', 'connection', 'content-length', 'accept-encoding', 'origin', 'referer']
const SKIP_RES = ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'content-security-policy', 'strict-transport-security', 'set-cookie']

export async function proxy(req: NextRequest) {
  const {pathname, search, host, protocol} = req.nextUrl
  if (pathname === '/experience-what-they-feel') return NextResponse.redirect(new URL('/experience', req.url), 307)
  if (owns(pathname)) return NextResponse.next()

  try {
    const headers = new Headers()
    req.headers.forEach((v, k) => { if (!SKIP_REQ.includes(k) && !k.startsWith('x-vercel') && !k.startsWith('x-forwarded') && !k.startsWith('x-middleware')) headers.set(k, v) })
    headers.set('accept-encoding', 'identity')
    if (req.headers.has('origin')) headers.set('origin', LIVE)
    const ref = req.headers.get('referer')
    if (ref) headers.set('referer', ref.replace(`${protocol}//${host}`, LIVE))
    const xff = req.headers.get('x-forwarded-for')
    if (xff) headers.set('x-forwarded-for', xff)

    const hasBody = !['GET', 'HEAD'].includes(req.method)
    const r = await fetch(LIVE + pathname + search, {
      method: req.method, headers, redirect: 'manual',
      body: hasBody ? await req.arrayBuffer() : undefined,
    })

    const out = new Headers()
    r.headers.forEach((v, k) => {
      if (SKIP_RES.includes(k)) return
      if (k === 'location') v = v.replace(LIVE, `${protocol}//${host}`)
      out.set(k, v)
    })
    const cookies = (r.headers as Headers & {getSetCookie?: () => string[]}).getSetCookie?.() ?? []
    for (const c of cookies) out.append('set-cookie', c.replace(/;\s*domain=[^;]+/i, ''))

    const type = r.headers.get('content-type') || ''
    if (type.includes('text/html') || type.includes('text/x-component')) {
      let b = await r.text()
      if (type.includes('text/html')) {
        const FONT_PRELOAD = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">'
        if (b.includes('</head>')) b = b.replace('</head>', () => FONT_PRELOAD + '</head>')
        const inj = SITE_PATCH + (MILO_SNIPPET || '') + '<script src="/decor/apps-patch.js?v=16" defer></script><script src="/api/i18n/client" defer></script>'
        b = b.includes('</body>') ? b.replace('</body>', () => inj + '</body>') : b + inj
      }
      b = b.replace(/(["'(])\/experience-what-they-feel(?![\w-])/g, '$1/experience')
      return new Response(b, {status: r.status, headers: out})
    }
    return new Response(r.body, {status: r.status, headers: out})
  } catch {
    return new Response('Could not reach manaslearning.com', {status: 502})
  }
}

export const config = {matcher: '/:path*'}
