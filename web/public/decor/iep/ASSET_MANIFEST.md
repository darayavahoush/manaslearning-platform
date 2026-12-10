# M.A.N.A.S Learning: IEP & Clinical Session Planner Asset Manifest

All assets are crafted in the signature M.A.N.A.S editorial watercolor & gouache aesthetic (soft natural washes, visible cold-press paper grain, warm sage/honey/terracotta palette, non-clinical, dignified).

| Asset | WebP Path | JPG Fallback | Dimensions | File Size (WebP) | Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Collaborative Pediatric Clinical Studio** | `/decor/iep/iep-hero-clinical-studio.webp` | `/decor/iep/iep-hero-clinical-studio.jpg` | 1376 × 768 px | 197.3 KB | Hero banner for IEP & 60-Minute Session Planner Portal |
| **Occupational Therapy & Sensory Integration** | `/decor/iep/iep-discipline-ot.webp` | `/decor/iep/iep-discipline-ot.jpg` | 1200 × 669 px | 190.9 KB | Discipline Card & Preset Visual for OT / Sensory Regulation |
| **Speech-Language Pathology & Communicative Joy** | `/decor/iep/iep-discipline-slp.webp` | `/decor/iep/iep-discipline-slp.jpg` | 1200 × 896 px | 188.7 KB | Discipline Card & Preset Visual for SLP / Social Communication |
| **Special Education & Multisensory Literacy** | `/decor/iep/iep-discipline-sped.webp` | `/decor/iep/iep-discipline-sped.jpg` | 1200 × 896 px | 166.0 KB | Discipline Card & Preset Visual for Special Ed / Reading Remediation |
| **Multidisciplinary Care Conference & Parent Partnership** | `/decor/iep/iep-care-conference.webp` | `/decor/iep/iep-care-conference.jpg` | 1376 × 768 px | 213.3 KB | Call Intelligence & Multi-Call Summaries Feature Banner |
| **Active Session Flow & Sensory Motor Station** | `/decor/iep/iep-session-flow.webp` | `/decor/iep/iep-session-flow.jpg` | 1376 × 768 px | 186.5 KB | 60-Minute Ready Session Plan & Data Sheet Header Banner |

## Usage in Next.js Components
```jsx
<picture>
  <source srcset="/decor/iep/iep-hero-clinical-studio.webp" type="image/webp" />
  <img src="/decor/iep/iep-hero-clinical-studio.jpg" alt="Pediatric Clinical Studio" className="w-full h-auto object-cover rounded-2xl" />
</picture>
```