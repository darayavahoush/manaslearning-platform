'use client'
import {useEffect, useState} from 'react'
import type {FormEvent, ReactNode} from 'react'
import ParentLogin from '../ParentLogin'
import {clearParentToken, getParentToken, parentFetch} from '../parentAuth'

type T = {id: string; title: string; description: string; durationMins: number; priceINR: number; requiresLogin?: boolean; payOnline?: boolean}
type S = {startAt: string; label: string}
const ist = (ms: number) => new Date(ms + 19800000).toISOString().slice(0, 10)
const longDay = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'})
const monthName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', {month: 'long', year: 'numeric', timeZone: 'UTC'})
const shiftMonth = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7) }
const t12 = (hm: string) => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
const input = 'w-full rounded-xl border border-cream-dark bg-cream px-4 py-3 text-base outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20'

function Step({n, title, children}: {n: number; title: string; children: ReactNode}) {
  return (
    <section className="relative rounded-3xl bg-white p-5 shadow-[0_4px_24px_rgba(118,49,10,0.08)] sm:p-7">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-base font-bold text-white">{n}</span>
        <h2 className="font-patrick text-2xl text-text-brown">{title}</h2>
      </div>
      {children}
    </section>
  )
}

export default function Consult() {
  const [types, setTypes] = useState<T[]>([])
  const [t, setT] = useState<T | null>(null)
  const [isIepUnlocked, setIsIepUnlocked] = useState(false)
  const [today, setToday] = useState('')
  const [month, setMonth] = useState('')
  const [avail, setAvail] = useState<Record<string, number>>({})
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<S[]>([])
  const [slot, setSlot] = useState<S | null>(null)
  const [f, setF] = useState({parentName: '', email: '', phone: '', childName: '', childAge: '', concern: ''})
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState<null | {needsPayment: boolean; pendingEmail?: boolean}>(null)
  const [parent, setParent] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!getParentToken()) return
    parentFetch('/api/auth/me').then(async (r) => { if (r.ok) setParent((await r.json()).email); else clearParentToken() })
  }, [])

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('embed')) { const h = document.querySelector('header') as HTMLElement | null; if (h) h.style.display = 'none' }
    const iepAllowed = (q.get('from') === 'dashboard' && q.get('assessment') === 'paid') || q.get('iep') === 'true'

    fetch('/api/types').then((r) => r.json()).then((list: T[]) => {
      const td = ist(Date.now())
      setToday(td)
      setMonth(td.slice(0, 7))
      setIsIepUnlocked(iepAllowed)
      setTypes(list)
      const initial =
        (iepAllowed && list.find((x) => x.id === 'iep-consultation')) ||
        (q.get('type') && list.find((x) => x.id === q.get('type') && x.id !== 'iep-consultation')) ||
        list.find((x) => x.id === 'free-counselling') ||
        list[0] ||
        null
      setT(initial)
    })
  }, [])

  const loadAvail = () => { if (t && month) fetch(`/api/availability?type=${t.id}&month=${month}`).then((r) => r.json()).then(setAvail) }
  const loadSlots = () => { if (t && date) fetch(`/api/slots?type=${t.id}&date=${date}`).then((r) => r.json()).then(setSlots) }
  useEffect(() => { setDate(''); setSlots([]); setSlot(null); loadAvail() }, [t]) // eslint-disable-line
  useEffect(() => { loadAvail() }, [month]) // eslint-disable-line
  useEffect(() => { setSlot(null); loadSlots() }, [date]) // eslint-disable-line

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!t || !slot) return
    setBusy(true); setMsg('')
    const r = await parentFetch('/api/book', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...f, typeId: t.id, startAt: slot.startAt})})
    const j = await r.json()
    setBusy(false)
    if (r.ok && j.needsPayment && j.payOnline) { window.location.href = `/pay?booking=${encodeURIComponent(j.bookingId)}`; return }
    if (r.ok) setDone({needsPayment: j.needsPayment, pendingEmail: j.pendingEmail})
    else if (r.status === 401) { clearParentToken(); setParent(null) }
    else { setMsg(j.error || 'Something went wrong.'); if (r.status === 409) { setSlot(null); loadSlots(); loadAvail() } }
  }

  if (done) return (
    <main className="mx-auto max-w-xl px-5 py-16 text-center">
      <div className="rounded-3xl bg-white p-8 shadow-[0_4px_24px_rgba(118,49,10,0.08)] sm:p-12">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent-green/60 text-3xl">{done.pendingEmail ? '✉️' : '✓'}</div>
        <h1 className="mt-5 font-patrick text-4xl text-primary">{done.pendingEmail ? 'Check your email' : done.needsPayment ? 'Almost there!' : 'You’re booked!'}</h1>
        <p className="mt-4 text-text-brown">
          {done.pendingEmail
            ? <>We sent a confirmation link to <b>{f.email}</b>. Click it to confirm <b>{t?.title}</b> on <b>{longDay(date)}</b> at <b>{slot ? t12(slot.label) : ''} IST</b>. We’re holding your time for 15 minutes.{done.needsPayment && <> This session has a fee, and our team will contact you to arrange payment before the session.</>}</>
            : done.needsPayment ? 'Your slot is held. Our team will contact you to arrange the consultation fee before your session.'
            : `${t?.title} on ${longDay(date)} at ${slot ? t12(slot.label) : ''} IST. A confirmation email with a calendar invite is on its way.`}
        </p>
        {done.pendingEmail && <p className="mt-3 text-base text-brown-light">Can’t see it? Check spam or promotions.</p>}
        {parent && <a href="/my/consultations" className="mt-8 mr-3 inline-block rounded-full bg-primary px-6 py-3 text-base font-semibold text-white hover:bg-brand-orange">View my consultations</a>}
        <a href="https://www.manaslearning.com" className="mt-8 inline-block rounded-full bg-cream-dark px-6 py-3 text-base font-semibold text-text-brown hover:bg-primary hover:text-white">Back to Manas Learning</a>
      </div>
    </main>
  )

  const first = month ? new Date(month + '-01T00:00:00Z') : null
  const lead = first ? (first.getUTCDay() + 6) % 7 : 0
  const daysIn = month ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate() : 0
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({length: daysIn}, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]

  const visibleTypes = types.filter((x) => x.id !== 'iep-consultation' || isIepUnlocked)

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-accent-green/20 via-cream to-background px-5 pb-10 pt-12 text-center">
        <span className="relative inline-block px-8 py-2">
          <img src="/decor/brush-green.webp" alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill opacity-80" />
          <h1 className="relative font-patrick text-5xl text-primary sm:text-6xl">Book a consultation</h1>
        </span>
        <p className="mx-auto mt-3 max-w-xl text-text-brown">Talk to our team about your child’s learning journey. Choose a session, pick a time that suits you, and confirm by email.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm font-medium text-text-brown">
          {['1. Choose a session', '2. Pick a time', '3. Confirm by email'].map((x) => <span key={x} className="rounded-full bg-white/80 px-4 py-1.5 shadow-sm">{x}</span>)}
        </div>
      </section>

      <main className="mx-auto -mt-2 grid max-w-4xl gap-6 px-5 pb-8">
        <Step n={1} title="Choose a session">
          {isIepUnlocked && (
            <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 text-sm font-semibold text-emerald-900 shadow-sm">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white text-sm">★</span>
              <span>Individualised Education Programme (IEP) consultation unlocked. It is linked to your paid assessment profile.</span>
            </div>
          )}

          <div className={`grid gap-4 ${visibleTypes.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
            {visibleTypes.map((x) => (
              <button
                key={x.id}
                onClick={() => setT(x)}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 p-4 text-left transition duration-200 ${
                  t?.id === x.id ? 'border-primary bg-primary/5 shadow-lg' : 'border-cream-dark bg-cream hover:border-amber hover:shadow-md'
                }`}
              >
                <div className="relative mb-3 aspect-[4/3] w-full overflow-hidden rounded-xl bg-white shadow-inner">
                  <img
                    src={`/decor/${x.id.replace(/-/g, '_')}.webp`}
                    alt={x.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    onError={(e) => { e.currentTarget.style.display = 'none' }}
                  />
                  {x.id === 'iep-consultation' && (
                    <span className="absolute top-2.5 right-2.5 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white shadow">
                      Dashboard only
                    </span>
                  )}
                </div>
                <div className="font-semibold text-text-brown text-base">{x.title}</div>
                <div className="mt-1 text-sm text-brown-light">
                  {x.durationMins} min · <span className="font-semibold text-card-green">{x.priceINR ? `₹${x.priceINR}` : 'Free'}</span>
                </div>
                {x.description && <p className="mt-2 text-sm text-brown-light line-clamp-2">{x.description}</p>}
              </button>
            ))}
          </div>

          {t?.requiresLogin && (
            <p className="mt-4 rounded-2xl bg-cream px-4 py-3 text-sm text-text-brown">{t.title} needs a login. {parent ? <>You’re logged in as <b>{parent}</b>.</> : 'You’ll be asked to log in with an email code after you pick a time.'} Free counselling doesn’t need one.</p>
          )}

          {!isIepUnlocked && (
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-[#f4faf6] p-4 text-sm text-text-brown">
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">i</span>
                <div>
                  <span className="font-semibold text-emerald-950">Looking for an IEP Consultation?</span>
                  <p className="mt-0.5 text-text-brown/80">
                    Individualised Education Programme (IEP) planning sessions are unlocked from your parent dashboard once you complete a comprehensive paid assessment.
                  </p>
                </div>
              </div>
              <a
                href="/my/consultations"
                className="shrink-0 inline-flex items-center justify-center rounded-full bg-emerald-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-800 shadow-sm"
              >
                Parent Dashboard →
              </a>
            </div>
          )}
        </Step>

        <Step n={2} title="Pick a day and time">
          {t && (
            <>
              {t && t.priceINR > 0 && (
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  <b>Fee: ₹{t.priceINR}.</b> {t.payOnline ? 'After you confirm your details you’ll be taken to a secure Paytm page to pay. Your time is held for 30 minutes while you pay.' : 'You are not charged on this page. Online payment is not switched on yet, so our team will contact you to arrange payment before your session.'}
                </div>
              )}
              <p className="-mt-2 mb-4 text-sm text-brown-light">All times are India time (IST). <a href="/booking-policy" className="font-semibold text-primary underline">Flexible booking &amp; rebooking policy</a>.</p>
              <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <button disabled={month <= today.slice(0, 7)} aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className="h-9 w-9 rounded-full bg-cream-dark text-text-brown hover:bg-amber/40 disabled:opacity-30">←</button>
                    <div className="font-semibold text-text-brown">{month && monthName(month)}</div>
                    <button aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="h-9 w-9 rounded-full bg-cream-dark text-text-brown hover:bg-amber/40">→</button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-sm font-medium text-muted-gray">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
                  </div>
                  <div className="mt-1 grid grid-cols-7 gap-1">
                    {cells.map((d, i) => {
                      if (!d) return <div key={i} />
                      const ok = !!avail[d]
                      return (
                        <button key={d} disabled={!ok} aria-label={longDay(d)} aria-pressed={d === date} onClick={() => setDate(d)}
                          className={`aspect-square rounded-xl text-base transition ${d === date ? 'bg-primary font-bold text-white shadow-md' : ok ? 'bg-accent-green/60 font-medium text-text-brown hover:bg-accent-green' : 'text-muted-gray/60'} ${d === today && d !== date ? 'ring-2 ring-primary' : ''}`}>
                          {Number(d.slice(8))}
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-3 flex gap-4 text-sm text-brown-light">
                    <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded bg-accent-green" />Times available</span>
                    <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded ring-2 ring-primary" />Today</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-cream p-4">
                  <div className="font-semibold text-text-brown">{date ? longDay(date) : 'Select a day'}</div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {!date && <p className="col-span-2 text-base text-muted-gray">Green days have open times.</p>}
                    {date && slots.length === 0 && <p className="col-span-2 text-base text-muted-gray">No times left this day.</p>}
                    {slots.map((s) => (
                      <button key={s.startAt} onClick={() => setSlot(s)} className={`rounded-xl border px-3 py-2 text-base transition ${slot?.startAt === s.startAt ? 'border-primary bg-primary text-white shadow-md' : 'border-cream-dark bg-white text-text-brown hover:border-primary'}`}>{t12(s.label)}</button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </Step>

        {t && slot && t.requiresLogin && !parent && (
          <Step n={3} title="Log in to book">
            <ParentLogin onLoggedIn={setParent} intro={`${t.title} needs a quick login so your booking shows up in your dashboard. We’ll email you a 6-digit code.`} />
          </Step>
        )}

        {t && slot && (!t.requiresLogin || parent) && (
          <Step n={3} title="Your details">
            {parent && <p className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-cream px-4 py-2 text-sm text-text-brown"><span>Logged in as <b>{parent}</b></span><button type="button" onClick={() => { clearParentToken(); setParent(null) }} className="underline">Log out</button></p>}
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              <input required className={input} placeholder="Your name *" value={f.parentName} onChange={(e) => setF({...f, parentName: e.target.value})} />
              <input required type="email" disabled={!!parent} className={`${input} disabled:opacity-70`} placeholder="Email * (we’ll send a confirmation link)" value={parent ?? f.email} onChange={(e) => setF({...f, email: e.target.value})} />
              <input required className={input} placeholder="Phone / WhatsApp *" value={f.phone} onChange={(e) => setF({...f, phone: e.target.value})} />
              <input className={input} placeholder="Child’s name" value={f.childName} onChange={(e) => setF({...f, childName: e.target.value})} />
              <input className={input} placeholder="Child’s age" value={f.childAge} onChange={(e) => setF({...f, childAge: e.target.value})} />
              <textarea className={`${input} sm:col-span-2`} rows={3} placeholder="What would you like help with?" value={f.concern} onChange={(e) => setF({...f, concern: e.target.value})} />
              {msg && <p className="rounded-xl bg-card-red/10 px-4 py-2 text-base text-card-red sm:col-span-2">{msg}</p>}
              <button disabled={busy} className="rounded-full bg-primary px-6 py-3.5 font-semibold text-white shadow-md transition hover:bg-brand-orange disabled:opacity-60 sm:col-span-2">
                {busy ? 'Booking…' : t.priceINR > 0 && t.payOnline ? `Continue to payment · ${longDay(date)} at ${t12(slot.label)}` : `Book ${longDay(date)} at ${t12(slot.label)}`}
              </button>
            </form>
          </Step>
        )}
      </main>
    </>
  )
}
