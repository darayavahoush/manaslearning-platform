import fs from 'node:fs'
import path from 'node:path'
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  HeadingLevel,
  WidthType,
  BorderStyle,
  AlignmentType,
  ShadingType,
} from 'docx'

const TEAL_PRIMARY = '0D5C58'
const AMBER_ACCENT = 'B45309'
const DARK_SLATE = '0F172A'
const MUTED_GRAY = '475569'
const LIGHT_BG = 'F8FAFC'
const BORDER_COLOR = 'CBD5E1'

function heading1(text) {
  return new Paragraph({
    children: [new TextRun({ text, bold: true, size: 30, color: TEAL_PRIMARY })],
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 140 },
  })
}

function heading2(text) {
  return new Paragraph({
    children: [new TextRun({ text, bold: true, size: 24, color: DARK_SLATE })],
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 260, after: 100 },
  })
}

function heading3(text) {
  return new Paragraph({
    children: [new TextRun({ text, bold: true, size: 21, color: AMBER_ACCENT })],
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 180, after: 80 },
  })
}

function bodyPara(text, options = {}) {
  return new Paragraph({
    children: [
      new TextRun({
        text,
        size: 20,
        color: options.color || '334155',
        bold: !!options.bold,
        italics: !!options.italics,
      }),
    ],
    spacing: { after: 120 },
  })
}

function bullet(boldPrefix, restText) {
  return new Paragraph({
    children: [
      new TextRun({ text: `• ${boldPrefix}: `, bold: true, size: 20, color: DARK_SLATE }),
      new TextRun({ text: restText, size: 20, color: '334155' }),
    ],
    indent: { left: 360 },
    spacing: { after: 100 },
  })
}

function createMatrixTable() {
  const headerCells = [
    'Assessment Module',
    'Behavioral Task',
    'Neurocognitive Construct',
    'Neural Circuitry',
    'DSM-5-TR Alignment',
    'Key Citations',
  ].map(
    (h) =>
      new TableCell({
        children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 18, color: 'FFFFFF' })] })],
        shading: { type: ShadingType.CLEAR, fill: TEAL_PRIMARY },
        margins: { top: 120, bottom: 120, left: 140, right: 140 },
      })
  )

  const rowsData = [
    [
      'ADHD: Sustained Attention',
      'Spotting the Sunbirds',
      'Continuous Performance (Go/No-Go)',
      'Right frontoparietal vigilance network; Locus coeruleus',
      'DSM-5 314.00 (Criterion A.1: Inattention)',
      'Rosvold et al. (1956); Conners (1995, 2014)',
    ],
    [
      'ADHD: Processing Stability',
      'Telemetry Engine',
      'Intra-Individual RTV & Signal Detection (d\', beta)',
      'Default Mode Network (DMN) suppression failure',
      'Cognitive endophenotype of attentional lapses',
      'Castellanos & Tannock (2002); Kofler et al. (2013)',
    ],
    [
      'ADHD: Selective Attention',
      'The Solar Chevrons',
      'Flanker Spatial Conflict Resolution',
      'Dorsal Anterior Cingulate Cortex (dACC); Pre-SMA',
      'DSM-5 314.00 (Criterion A.1.d, A.1.e)',
      'Eriksen & Eriksen (1974); Ridderinkhof et al. (2004)',
    ],
    [
      'ADHD: Working Memory',
      'Star Constellations',
      'Visuospatial Sketchpad Span',
      'Dorsolateral Prefrontal Cortex (DLPFC); Parietal',
      'DSM-5 314.00 (Criterion A.1.f: Organization)',
      'Corsi (1972); Martinussen et al. (2005)',
    ],
    [
      'ADHD: Motor Delay',
      'The Patience Charge',
      'Motor Delay Inhibition & Low-Rate Persistence',
      'Ventral striatum; Fronto-limbic dopaminergic pathways',
      'DSM-5 314.00 (Criterion A.2: Impulsivity)',
      'Sonuga-Barke (2002); Mischel et al. (1972)',
    ],
    [
      'Autism: Joint Attention',
      'The Whispering Urns',
      'Response & Initiation of Joint Attention (RJA/IJA)',
      'Right Temporoparietal Junction (rTPJ); STS',
      'DSM-5 299.00 (Criterion A.1, A.2: Social Reciprocity)',
      'Mundy & Newell (2007); Scaife & Bruner (1975)',
    ],
    [
      'Autism: Affect & ToM',
      'Feelings Match & Story',
      'Facial Emotion Decoding & Theory of Mind',
      'Fusiform face area; Medial Prefrontal Cortex (mPFC)',
      'DSM-5 299.00 (Criterion A.2: Nonverbal Communication)',
      'Baron-Cohen et al. (1985, 2001); Ekman (1992)',
    ],
    [
      'Autism: Cognitive Shift',
      'Alchemical Gem Sort',
      'Executive Rule Switching (DCCS)',
      'Dorsolateral Prefrontal Cortex; Inferior Frontal',
      'DSM-5 299.00 (Criterion B.1, B.2: Rigid Routines)',
      'Zelazo (2006); Heaton (1981); Ozonoff et al. (1991)',
    ],
    [
      'Autism: Sensory Profiling',
      'The Sensory Haven',
      'Environmental Threshold Self-Titration',
      'Thalamocortical sensory gating; Insula',
      'DSM-5 299.00 (Criterion B.4: Sensory Reactivity)',
      'Dunn (1997, 2014); Parham et al. (2007)',
    ],
  ]

  const tableRows = [
    new TableRow({ children: headerCells }),
    ...rowsData.map(
      (cols, idx) =>
        new TableRow({
          children: cols.map(
            (c) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: c, size: 17, color: '1E293B' })] })],
                shading: { type: ShadingType.CLEAR, fill: idx % 2 === 0 ? 'FFFFFF' : LIGHT_BG },
                margins: { top: 90, bottom: 90, left: 110, right: 110 },
              })
          ),
        })
    ),
  ]

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
      bottom: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
      left: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
      right: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
      insideVertical: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
    },
    rows: tableRows,
  })
}

function buildDocument() {
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1200, bottom: 1200, left: 1200, right: 1200 },
          },
        },
        children: [
          // Header / Title Block
          new Paragraph({
            text: 'M.A.N.A.S LEARNING CLINICAL & SCIENTIFIC DOSSIER',
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { after: 100 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'SCIENTIFIC FOUNDATIONS & CLINICAL VALIDATION OF THE NEURODEVELOPMENTAL ASSESSMENT BATTERY',
                bold: true,
                size: 24,
                color: TEAL_PRIMARY,
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { after: 140 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'Prepared for Clinical Review: Developmental Pediatricians, Clinical Psychologists, SLPs, OTs & Academic Review Boards',
                italics: true,
                size: 19,
                color: MUTED_GRAY,
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
          }),

          // Notice Box
          new Paragraph({
            children: [
              new TextRun({ text: 'CLINICAL DECISION SUPPORT SPECIFICATION: ', bold: true, color: AMBER_ACCENT }),
              new TextRun({
                text: 'This assessment battery is calibrated as an objective neurocognitive screening and decision support instrument (Class I). It does not provide autonomous medical diagnoses; it captures sub-second behavioral telemetry to substantiate clinical evaluation and IEP development.',
                italics: true,
                color: '334155',
              }),
            ],
            spacing: { after: 240 },
          }),

          heading1('1. Executive Overview & Intended Use'),
          bodyPara(
            'The Manas Neurodevelopmental Assessment Battery digitizes established experimental psychology paradigms to provide parents and healthcare providers with accessible, high-resolution cognitive telemetry for children aged 4 to 16. At the ₹799 price tier, it democratizes developmental screening across India, offering objective behavioral metrics that bridge the gap between subjective parent questionnaires (e.g. Vanderbilt, Conners-3, M-CHAT) and prohibitive multi-hour in-clinic neuropsychological testing.'
          ),

          heading1('2. Construct Mapping & DSM-5-TR Alignment Matrix'),
          createMatrixTable(),
          new Paragraph({ spacing: { after: 260 } }),

          heading1('3. ADHD Assessment Battery: Scientific Foundations (Sunbird Valley)'),
          heading2('3.1 Continuous Performance Task (Spotting the Sunbirds)'),
          bodyPara(
            'Based on the classical Continuous Performance Test paradigm established by Rosvold et al. (1956) and standardized by Conners (1995, 2014), the child is presented with a rapid sequence of 60 visual stimuli across four variable inter-stimulus intervals (850ms, 1200ms, 1600ms, and 2050ms). A 70/30 target-to-distractor ratio measures sustained vigilance and top-down motor inhibition.'
          ),
          bullet('Omission Errors', 'Target presentations where the child fails to tap, reflecting spontaneous attentional lapses and default-mode intrusions.'),
          bullet('Commission Errors', 'Non-target presentations where the child taps inappropriately, measuring motor impulsivity and failure of frontal inhibition.'),
          bullet('Vigilance Drift', 'Evaluation of hit accuracy and speed between early trials (Block 1-3) vs. late trials (Block 4-6), isolating cognitive stamina.'),

          heading2('3.2 Intra-Individual Reaction Time Variability (RTV) & Signal Detection'),
          bodyPara(
            'Castellanos & Tannock (2002) and Kofler et al. (2013) demonstrated that trial-by-trial millisecond reaction time variability (RTV / HRT SD) is the premier neurocognitive endophenotype of ADHD, capturing periodic lapses in executive control. Signal Detection Theory (Green & Swets, 1966) calculates perceptual sensitivity (d\') and decision criteria (beta), separating sensory attention from motor response conservatism.'
          ),

          heading2('3.3 Eriksen Flanker Conflict Task (The Solar Chevrons)'),
          bodyPara(
            'Directly adapted from Eriksen & Eriksen (1974) and Ridderinkhof et al. (2004), the child steers a sky paddle in response to a central chevron surrounded by congruent (matching) or incongruent (opposing) flankers. The interference cost (Incongruent RT minus Congruent RT) measures the dorsal anterior cingulate cortex\'s efficacy in suppressing peripheral distraction.'
          ),

          heading2('3.4 Visuospatial Working Memory Span (Star Constellations)'),
          bodyPara(
            'Adapted from the Corsi Block-Tapping task (Corsi, 1972; Martinussen et al., 2005), this task scales from 2 to 8 items across a 2D spatial grid paired with harmonic frequencies. It quantifies the holding capacity of the visuospatial sketchpad, which is strongly predictive of classroom multi-step instruction following.'
          ),

          heading2('3.5 Delay Tolerance & Motor Persistence (The Patience Charge)'),
          bodyPara(
            'Grounded in the dual-pathway delay aversion model of ADHD (Sonuga-Barke, 2002), this task measures the child\'s ability to sustain a continuous motor hold until target completion, isolating delay aversion from pure inattention.'
          ),

          heading1('4. Autism Assessment Battery: Scientific Foundations (The Lantern Garden)'),
          heading2('4.1 Joint Attention & Gaze Referencing (The Whispering Urns)'),
          bodyPara(
            'Joint attention—coordinating visual attention with an interactive partner—is the foundational developmental cornerstone of social-communicative development (Scaife & Bruner, 1975; Mundy & Newell, 2007). The task evaluates Response to Joint Attention (RJA) across pointing cues and subtle gaze-only shifts, as well as Initiation of Joint Attention (IJA) where the child shares a discovery with the avatar partner.'
          ),

          heading2('4.2 Facial Affect Discrimination & Theory of Mind'),
          bodyPara(
            'Grounded in Theory of Mind research (Baron-Cohen et al., 1985, 2001) and basic emotion recognition (Ekman, 1992), children decode non-verbal facial affect and select empathetic prosocial interventions for emotionally distressed characters.'
          ),

          heading2('4.3 Dimensional Change Card Sort (Alchemical Gem Sorting)'),
          bodyPara(
            'Adapted from Zelazo\'s (2006) Dimensional Change Card Sort (DCCS) and the Wisconsin Card Sorting paradigm (Heaton, 1981; Ozonoff et al., 1991). The child sorts multidimensional gemstones by Color, followed by an unannounced rule shift to Shape. The engine records post-shift perseverative errors, quantifying executive set-shifting and cognitive flexibility.'
          ),

          heading2('4.4 Sensory Threshold Calibration (The Sensory Haven)'),
          bodyPara(
            'Reflecting the sensory processing framework developed by Dunn (1997, 2014) and Parham et al. (2007), the child interactively adjusts environmental illumination, acoustics, and tactile compression to define individual sensory comfort thresholds for occupational therapy intervention.'
          ),

          heading1('5. Statistical Defensibility & Privacy Governance'),
          bullet('95% Wilson Score Confidence Intervals', 'Binomial proportions are calculated with asymmetric 95% Wilson intervals; wide intervals (>0.35) are explicitly flagged as preliminary.'),
          bullet('Artifact Rejection', 'Taps under 150ms are filtered as anticipatory motor errors; inactivity pauses over 10s trigger automatic pacing holds.'),
          bullet('India DPDP Act 2023 Compliance', 'Zero identifiable health records (PII) are stored on public servers. Optional computer vision webcam tracking operates 100% on-device in WebAssembly.'),

          heading1('6. Key Academic References (APA 7th Edition)'),
          bodyPara('1. Baddeley, A. D., & Hitch, G. (1974). Working memory. Psychology of Learning and Motivation, 8, 47–89.'),
          bodyPara('2. Baron-Cohen, S., Leslie, A. M., & Frith, U. (1985). Does the autistic child have a "theory of mind"? Cognition, 21(1), 37–46.'),
          bodyPara('3. Baron-Cohen, S., et al. (2001). The "Reading the Mind in the Eyes" Test revised version. Journal of Child Psychology and Psychiatry, 42(2), 241–251.'),
          bodyPara('4. Castellanos, F. X., & Tannock, R. (2002). Neuroscience of ADHD: The search for endophenotypes. Nature Reviews Neuroscience, 3(8), 617–628.'),
          bodyPara('5. Conners, C. K. (2014). Conners Continuous Performance Test 3rd Edition (Conners CPT 3). Multi-Health Systems.'),
          bodyPara('6. Corsi, P. M. (1972). Human memory and the medial temporal region of the brain. McGill University.'),
          bodyPara('7. Dawson, G., et al. (2004). Early social attention impairments in autism. Developmental Psychology, 40(2), 271–283.'),
          bodyPara('8. Dunn, W. (1997). The Sensory Profile: A discriminatory measure of children\'s sensory processing. American Journal of Occupational Therapy, 51(1), 25–34.'),
          bodyPara('9. Dunn, W. (2014). Sensory Profile 2: User\'s Manual. PsychCorp / Pearson.'),
          bodyPara('10. Ekman, P. (1992). An argument for basic emotions. Cognition & Emotion, 6(3-4), 169–200.'),
          bodyPara('11. Eriksen, B. A., & Eriksen, C. W. (1974). Effects of noise letters upon the identification of a target letter. Perception & Psychophysics, 16(1), 143–149.'),
          bodyPara('12. Green, D. M., & Swets, J. A. (1966). Signal Detection Theory and Psychophysics. John Wiley & Sons.'),
          bodyPara('13. Heaton, R. K. (1981). Wisconsin Card Sorting Test Manual. Psychological Assessment Resources.'),
          bodyPara('14. Kessels, R. P., et al. (2000). The Corsi Block-Tapping Task: Standardization and normative data. Applied Neuropsychology, 7(4), 252–258.'),
          bodyPara('15. Kofler, M. J., et al. (2013). Reaction time variability in ADHD: A meta-analytic review of 319 studies. Clinical Psychology Review, 33(6), 795–811.'),
          bodyPara('16. Martinussen, R., et al. (2005). A meta-analysis of working memory impairments in children with ADHD. J. Am. Acad. Child Adolesc. Psychiatry, 44(4), 377–384.'),
          bodyPara('17. Mundy, P., & Newell, L. (2007). Attention, joint attention, and social cognition. Current Directions in Psychological Science, 16(5), 269–274.'),
          bodyPara('18. Ozonoff, S., et al. (1991). Executive function deficits in high-functioning autistic individuals. Journal of Child Psychology and Psychiatry, 32(7), 1081–1105.'),
          bodyPara('19. Pierce, K., et al. (2011). Preference for geometric patterns early in life as a risk marker for autism. Archives of General Psychiatry, 68(1), 101–109.'),
          bodyPara('20. Ridderinkhof, K. R., et al. (2004). Neurocognitive mechanisms of cognitive control. Brain and Cognition, 56(2), 129–140.'),
          bodyPara('21. Rosvold, H. E., et al. (1956). A continuous performance test of brain damage. Journal of Consulting Psychology, 20(5), 343–350.'),
          bodyPara('22. Scaife, M., & Bruner, J. S. (1975). The capacity for joint attention in the infant. Nature, 256(5515), 265–266.'),
          bodyPara('23. Sonuga-Barke, E. J. S. (2002). Psychological heterogeneity in AD/HD: A dual pathway model. Behavioural Brain Research, 130(1-2), 29–36.'),
          bodyPara('24. Teicher, M. H., et al. (1996). Objective measurement of hyperactivity and attentional problems in ADHD. J. Am. Acad. Child Adolesc. Psychiatry, 35(3), 334–342.'),
          bodyPara('25. Zelazo, P. D. (2006). The Dimensional Change Card Sort (DCCS). Nature Protocols, 1(1), 297–301.'),
        ],
      },
    ],
  })

  return doc
}

async function run() {
  const doc = buildDocument()
  const buffer = await Packer.toBuffer(doc)
  const targetPath = path.resolve('/Users/ananyasridhar/work/vaakbot/web/docs/clinical/Manas_Neurocognitive_Assessment_Clinical_Evidence_Dossier.docx')
  fs.writeFileSync(targetPath, buffer)
  console.log(`Document successfully written to: ${targetPath} (${buffer.length} bytes)`)
}

run().catch((err) => {
  console.error('Error generating docx:', err)
  process.exit(1)
})
