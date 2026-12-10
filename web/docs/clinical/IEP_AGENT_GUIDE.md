# M.A.N.A.S IEP & 60-Minute Session Planner Agent — User & QA Testing Guide

A plain-English guide to opening, logging into, using, and testing the **IEP & 60-Minute Session Planner Agent** (including call transcription/summarization, draft IEP generation, the 60-minute therapy plan, live data sheet, AI Co-Pilot, and `.docx` export).

---

## 1. Quick Access Links

| What you want to open | Live Vercel Link | Local Dev Link (`npm run dev` in `web/`) | Auth required? |
|---|---|---|---|
| **IEP Agent (Direct Link)** | https://web-vert-nu-vcsh56lv8l.vercel.app/team/iep-planner | http://localhost:3000/team/iep-planner | **No** (currently directly accessible) |
| **Team & Admin Portal** | https://web-vert-nu-vcsh56lv8l.vercel.app/team | http://localhost:3000/team | **Yes** (Specialist or Admin password) |
| **20×20 Cancellation Task** *(linked inside IEP intake)* | https://web-vert-nu-vcsh56lv8l.vercel.app/assessments/cancellation | http://localhost:3000/assessments/cancellation | No |
| **Parent Consultation Booking** | https://web-vert-nu-vcsh56lv8l.vercel.app/consult | http://localhost:3000/consult | No (optional 6-digit email code for some consult types) |
| **Parent My Consultations** | https://web-vert-nu-vcsh56lv8l.vercel.app/my/consultations | http://localhost:3000/my/consultations | **Yes** (6-digit email OTP) |

> [!NOTE]
> Use the **`web-vert-nu-vcsh56lv8l.vercel.app`** URL rather than `www.manaslearning.com/team/iep-planner`. `manaslearning.com` still points to Netlify and returns `404` for `/team/iep-planner`.

---

## 2. All Logins & How Access Works

### A. IEP Agent Page (`/team/iep-planner`)
- **Today:** `/team/iep-planner` opens directly without a login screen so therapists and QA testers can test right away.
- It is also linked from inside the **Team Dashboard** header (`⚡ IEP & 60-Min Planner`) once a clinician logs in at `/team`.

### B. Team & Admin Portal (`/team`)

The Team Portal has **two login tabs**:

#### 1) Clinic Administrator Login (`Clinic Administrator` tab)
- **Email / Identity:** `admin@manaslearning.com` (Clinical Operations Director)
- **Password:** Stored in the **`TEAM_ADMIN_PASSWORD`** secret environment variable:
  - **Production (Vercel):** Set under Project Settings → Environment Variables (`TEAM_ADMIN_PASSWORD` + `SESSION_SECRET`).
  - **Local dev (`npm run dev`):** If `TEAM_ADMIN_PASSWORD` is omitted from `web/.env.local`, `lib/auth.ts` generates a temporary one-time password on boot and prints it in your terminal:
    ```text
    [team-auth] TEAM_ADMIN_PASSWORD not set. Dev-only admin password for this run: <random-password>
    ```
  - *(In production, Admin login is disabled unless `TEAM_ADMIN_PASSWORD` and a 16+ char `SESSION_SECRET` are set.)*
- **What Admin can do:** View all specialists' schedules & bookings, add new team members, and **set or reset any specialist's password**.

#### 2) Specialist Login (`Specialist Login` tab)
Select your profile from the dropdown and enter that specialist's unique password (stored as an `scrypt` hash in Azure Blob `db.json` in production, or `web/data/db.json` locally):

| Profile ID | Name | Email | Role |
|---|---|---|---|
| `dr-manasi` | Dr. Manasi Valluri | `manasi@manaslearning.com` | Founder & Developmental Specialist |
| `ananya-sridhar` | Ananya Sridhar | `ananya@manaslearning.com` | Senior Special Educator & Remedial Specialist |
| `dr-radhika` | Dr. Radhika Sharma | `radhika@manaslearning.com` | Occupational Therapist & Sensory Specialist |
| `kavitha-s` | Kavitha Sundaram | `kavitha@manaslearning.com` | Speech-Language Pathologist |
| `arun-kumar` | Arun Kumar | `arun@manaslearning.com` | Clinical Child Psychologist |

> [!TIP]
> **Forgot or need a test specialist password?**  
> Sign into `/team` using the **Clinic Administrator** tab (`TEAM_ADMIN_PASSWORD`), open the Team Members section, and set a fresh password for any specialist (e.g., `ananya-sridhar`) or add a new test specialist. Rate limiting allows **8 failed attempts per 10 minutes** before temporarily throttling (`429`).

### C. Parent Portal (`/my/consultations` & `/consult`)
- Parents do **not** use passwords. They enter their email, click to receive a **6-digit verification code** (`POST /api/auth/request`), and verify it (`POST /api/auth/verify`).
- Codes expire in **10 minutes** (60-second resend cooldown).
- **Local dev without SMTP (`SMTP_HOST` empty):** Check `web/data/outbox/` — the generated 6-digit login code email is written there so you don't need real email delivery while testing locally.

---

## 3. Step-by-Step Guide: Using the IEP Agent

### Step 1 — Load a Preset or Fill Child Intake
At the top under **Child Intake & Clinical Parameters**, either click one of the **1-Click Clinical Presets** or enter custom details:

1. **ADHD 6yo · Aarav S.** *(Occupational Therapy · Clinic Centre · 8 weeks)*
2. **ASD 5yo · Ananya D.** *(Speech-Language Pathology · Online Teletherapy · 12 weeks)*
3. **Dyslexia 8yo · Rohan I.** *(Special Education · Home-Based · 8 weeks)*

You can also customize:
- Child Name, Age, Gender, Primary Diagnosis, Secondary Conditions
- **Therapist Discipline:** Occupational Therapy (`ot`), Speech-Language Pathology (`slp`), or Special Education (`special_ed`)
- **Delivery Mode:** Clinic Centre (`centre`), Online Teletherapy (`online`), or Home-Based with Indian household materials (`home`)
- **Assessment Findings & Quest Metrics** (or click `🎯 Launch 20×20 Cancellation Task ↗` to open the cancellation screener)
- **Parent / Teacher Priorities** (one per line) and **DPDP Act 2023 consent** checkbox

### Step 2 — Generate the Draft Plan & Session Architecture
Click **`⚡ Generate 10-Section Defensible IEP & Ready 60-Min Plan`**.

Four workspace tabs appear:

| Tab | What's inside | What you can do |
|---|---|---|
| **📜 10-Section Short-Term IEP** | Complete clinical IEP (baseline PLOP, sensory/motor/speech profile, Indian home routine mapping, safety & consent tags, editable short-term SMART goals) | Edit goal wording/criteria directly; click **`Sign Off Document`** once reviewed |
| **⏱️ Ready-to-Run 60-Minute Session Plan** | 6 structured blocks totaling 60 minutes, adapted to Clinic / Online / Home mode and Indian household materials | Follow step-by-step therapist script, parent coaching cues, and safety checks |
| **📊 Live Data & Decision Sheet** | Per-trial tracking table + Manas clinical progression decision codes | Record trial accuracy (`LEVEL_UP`, `CONFIRM_NEXT`, `CONTINUE_NEW_MATERIALS`, `STEP_DOWN`, `BREAK_DOWN`, `REFER`) |
| **📞 IEP Call Intelligence** | Timeline of intake & progress review calls, structured summaries, action items, verbatim transcripts | Add new call transcripts, run AI synthesis, and sync findings into the IEP draft |

### Step 3 — Transcribe / Summarize a Call & Sync to Draft IEP
1. Open the **`📞 IEP Call Intelligence`** tab.
2. Browse the existing sample calls (**Baseline Intake & Clinical Diagnostic Conference** and **Week 4 Progress Review Call**) and expand **`View Verbatim Meeting Transcript`** at the bottom of a call card to inspect the raw conversation.
3. To add a new call, click the button to open **Transcribe & Summarize IEP Call**:
   - Pick **Call Type** (`Initial Intake Meeting`, `Week 4 Progress Review`, `Week 8/12 Term Review`, `School / Teacher Conference`, `Multidisciplinary Team Conference`)
   - Enter **Call Title** and **Attendees**
   - Paste real meeting dialogue/notes into **`Or Paste Transcript / Clinical Meeting Notes`**
   - Click **`⚡ Process with Azure AI`**
4. Review the generated summary (`Executive Overview`, `Parent & Teacher Observations`, `Goals Evaluated & Manas Decision Codes`, `Immediate Action Items`).
5. Click **`✨ Apply Findings to Current IEP Draft`** to automatically append the call's updated present-level delta + new priority goals into your intake summary and **regenerate the Draft IEP & 60-Minute Plan**.

> [!IMPORTANT]
> **Current Audio Upload Limitation (`Transcribe & Summarize IEP Call`):**  
> Selecting an audio file (`.m4a`, `.mp3`, `.wav`) in the modal currently attaches its **filename and file size metadata only** — the UI does **not** yet send raw audio bytes to Whisper STT (`app/team/iep-planner/page.tsx` lines 1833–1838). For real AI extraction from your own meeting, **paste the transcript text** into the notes box before clicking `Process with Azure AI`.

### Step 4 — Ask the AI Clinical Co-Pilot
1. Click **`🤖 AI Clinical Co-Pilot`** in the top header to open the floating drawer.
2. The Co-Pilot automatically receives the active child's context (`name`, `age`, `diagnosis`, `discipline`, `mode`, `callsCount`).
3. Ask questions like:
   - *"Give Indian kitchen substitutes for pincer grip warm-up at home"*
   - *"Child scored 55% on 3 trials — which Manas decision code applies?"*
   - *"How should I adapt Block 3 for online teletherapy?"*

### Step 5 — Sign Off & Export
Once the draft IEP is generated, two export buttons unlock in the top header:
- **`📄 Export Word (.docx)`** — Downloads `MANAS_IEP_<ChildName>_<Date>.docx` generated server-side via `POST /api/iep/export-docx`.
- **`🖨️ Print / Save PDF`** — Opens the browser print layout for saving as PDF.
- **`Sign Off Document`** — Switches status badge from `✎ Draft for Therapist Review` to `✓ Clinician Signed Off`.

---

## 4. End-to-End QA Test Checklist

Run through these 7 checks after any deployment or code change:

### UI Smoke Tests (Browser)
1. **Preset -> Draft IEP Flow:** Open `/team/iep-planner` → click **`ASD 5yo · Ananya D.`** → click **`⚡ Generate 10-Section Defensible IEP & Ready 60-Min Plan`** → confirm all 4 tabs render cleanly with no console errors.
2. **Edit Goal + Sign Off:** On Tab 1, edit any short-term objective field → click **`Sign Off Document`** → badge updates to **`✓ Clinician Signed Off`**.
3. **Call Intelligence -> Sync to Draft:** Open **`📞 IEP Call Intelligence`** → open **Transcribe & Summarize IEP Call** → paste:
   ```text
   Therapist: Let's review Aarav's week 4 progress.
   Mother: He now sits for 14 minutes with dough warm-up, but hand still cramps after 6 minutes of pencil writing.
   Teacher: Needs quiet seat away from hallway.
   ```
   Click **`⚡ Process with Azure AI`** → confirm new call appears at top of timeline with structured observations, goals, and action items → click **`✨ Apply Findings to Current IEP Draft`** → confirm tab switches to `📜 10-Section Short-Term IEP` and `Assessment Findings` includes the `[Update from ...]` block.
4. **AI Co-Pilot:** Click **`🤖 AI Clinical Co-Pilot`** → send *"Suggest Indian household sensory diet items"* → confirm tailored clinical reply appears (not a connection error).
5. **Word Export (`.docx`):** Click **`📄 Export Word (.docx)`** → confirm a non-empty `.docx` file downloads and opens cleanly in Word / Google Docs.
6. **Team Login Gate (`/team`):** Open `/team` → sign in as Clinic Administrator (`TEAM_ADMIN_PASSWORD`) → verify **`⚡ IEP & 60-Min Planner`** button appears in header and navigates cleanly to `/team/iep-planner`.

### API Verification (`curl`)

Run against `https://web-vert-nu-vcsh56lv8l.vercel.app` (or `http://localhost:3000`):

```bash
# 1. Verify IEP Planner page loads
curl -sI https://web-vert-nu-vcsh56lv8l.vercel.app/team/iep-planner | head -n 5

# 2. Verify Call Intelligence API (JSON response, x-matched-path: /api/iep/calls)
curl -s -X POST https://web-vert-nu-vcsh56lv8l.vercel.app/api/iep/calls \
  -H "Content-Type: application/json" \
  -d '{
    "childName": "Aarav Sharma",
    "callType": "progress_4wk",
    "callTitle": "Smoke Test Review",
    "rawTranscript": "Mother: Seated homework improved to 14 minutes after dough kneading. Teacher: Needs quiet corner seat."
  }'

# 3. Verify AI Co-Pilot API
curl -s -X POST https://web-vert-nu-vcsh56lv8l.vercel.app/api/iep/copilot \
  -H "Content-Type: application/json" \
  -d '{"message":"Child has tactile defensiveness with sticky textures. Suggest graded Indian household items."}'
```

---

## 5. Known Limitations & Good-to-Know Behaviour

1. **In-Memory React State on `/team/iep-planner`:** Generated IEPs, edited goals, and newly added calls currently live in browser React state and reset on a full page reload. Export `.docx` or Print/PDF before refreshing if you want to keep a draft.
2. **Audio File Upload Placeholder:** As noted in Section 3, uploading an audio file attaches metadata only; paste the transcript text for real Azure OpenAI clinical parsing.
3. **Azure OpenAI Fallback:** Both `/api/iep/calls` and `/api/iep/copilot` gracefully fall back to deterministic clinical rule templates if Azure OpenAI credentials (`AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT`) are missing or rate-limited.
4. **Deployment Root Directory:** Always run `vercel --prod` from `/Users/ananyasridhar/work/vaakbot` (repo root, **not** `web/`), because Vercel Project Settings configure `rootDirectory: "web"`.
