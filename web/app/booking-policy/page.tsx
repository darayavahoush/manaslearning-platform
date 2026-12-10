import type {Metadata} from 'next'

export const metadata: Metadata = {
  title: 'Flexible Booking & Rebooking Policy | M.A.N.A.S Learning',
  description: 'Clear guidelines for booking, rescheduling, and cancelling consultations at M.A.N.A.S Learning.',
}

export default function BookingPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <div className="rounded-3xl bg-white p-7 shadow-[0_4px_24px_rgba(118,49,10,0.08)] sm:p-10">
        <span className="inline-block rounded-full bg-accent-green/50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-text-brown">
          Consultation Guidelines
        </span>
        <h1 className="mt-3 font-patrick text-4xl text-primary sm:text-5xl">
          Flexible Booking &amp; Rebooking Policy
        </h1>
        <p className="mt-3 text-base text-brown-light">
          We understand that schedules with children can change. Here is how rescheduling, cancellations, and slot holds work for our sessions.
        </p>

        <div className="mt-8 grid gap-5">
          <section className="rounded-2xl border border-cream-dark bg-cream/60 p-5">
            <h2 className="font-patrick text-2xl text-text-brown">1. Rescheduling (Rebooking)</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-text-brown">
              <li>Paid consultations (Expert Consultation &amp; IEP Consultation) can be <strong>rescheduled once</strong> directly from your <a href="/my/consultations" className="font-semibold text-primary underline">My Consultations</a> dashboard.</li>
              <li>You may pick any available slot within <strong>14 days</strong> of your original appointment time (all times in IST).</li>
              <li>Rescheduling closes <strong>24 hours</strong> before the scheduled session start time.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-cream-dark bg-cream/60 p-5">
            <h2 className="font-patrick text-2xl text-text-brown">2. Cancellations &amp; Free Counselling</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-text-brown">
              <li><strong>Free Counselling:</strong> Can be cancelled anytime via your confirmation email link or dashboard.</li>
              <li><strong>Paid Consultations:</strong> Can be cancelled up to <strong>24 hours</strong> before the session start time. Within 24 hours, please contact our clinical team directly so we can assist you.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-cream-dark bg-cream/60 p-5">
            <h2 className="font-patrick text-2xl text-text-brown">3. Payment Hold &amp; Refunds</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-text-brown">
              <li>When booking a paid consultation online, your chosen time slot is held for <strong>30 minutes</strong> while payment is completed. Unpaid holds are automatically released.</li>
              <li>For refund timelines and service license cancellations, see our <a href="/cancellation-refund-policy" className="font-semibold text-primary underline">Cancellation and Refund Policy</a>.</li>
            </ul>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-cream-dark pt-6 text-sm text-brown-light">
          <span>Questions? Email <a href="mailto:support@manaslearning.com" className="font-semibold text-primary underline">support@manaslearning.com</a> or call <a href="tel:+919884031293" className="font-semibold text-primary underline">+91 988-403-1293</a>.</span>
          <div className="flex gap-3">
            <a href="/my/consultations" className="rounded-full bg-cream-dark px-5 py-2 font-semibold text-text-brown hover:bg-primary hover:text-white">My Consultations</a>
            <a href="/consult" className="rounded-full bg-primary px-5 py-2 font-semibold text-white hover:bg-brand-orange">Book a Session</a>
          </div>
        </div>
      </div>
    </main>
  )
}
