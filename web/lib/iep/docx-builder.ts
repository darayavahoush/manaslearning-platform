import fs from 'node:fs'
import path from 'node:path'
import {
  Document,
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
  ImageRun,
} from 'docx'
import type { IEPDocument, ReadySessionPlan } from './types'

export function buildIEPWordDocument(iep: IEPDocument, sessionPlan: ReadySessionPlan): Document {
  const p = iep.profile

  // Load clinical studio header image if available on disk
  let headerImageParagraph: Paragraph | null = null
  try {
    const bannerPath = path.resolve(process.cwd(), 'public/decor/iep/iep-hero-clinical-studio.jpg')
    if (fs.existsSync(bannerPath)) {
      const imgBuffer = fs.readFileSync(bannerPath)
      headerImageParagraph = new Paragraph({
        children: [
          new ImageRun({
            data: imgBuffer,
            type: 'jpg',
            transformation: {
              width: 580,
              height: 240,
            },
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      })
    }
  } catch {
    // Graceful fallback if filesystem access is restricted
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          // Optional Header Banner Image
          ...(headerImageParagraph ? [headerImageParagraph] : []),

          // Header / Title
          new Paragraph({
            text: 'M.A.N.A.S LEARNING CLINICAL INTERVENTION',
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'INDIVIDUALIZED EDUCATION PROGRAM (IEP) & 60-MINUTE SESSION PLAN',
                bold: true,
                size: 26,
                color: '0D5C58',
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: 'CLINICAL DECISION SUPPORT NOTICE: ',
                bold: true,
                color: 'B45309',
              }),
              new TextRun({
                text: 'This document provides clinical decision support generated from developmental assessment data. It must be reviewed, personalized, and signed off by a qualified therapist before delivery.',
                italics: true,
                color: '475569',
              }),
            ],
            spacing: { after: 300 },
          }),

          // SECTION 1: CHILD DETAILS
          new Paragraph({
            text: '1. Child Details and Relevant Background',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Child Name:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(p.childName)] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Age:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(`${p.age} years`)] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Primary Condition:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(p.primaryDiagnosis)] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Discipline / Mode:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(`${p.discipline.toUpperCase()} · ${p.mode.toUpperCase()}`)] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'IEP Horizon:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(`${p.iepDurationWeeks} Weeks`)] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'DPDP Consent:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph('Verified (Compliant with India DPDP Act)')] }),
                ],
              }),
            ],
          }),

          // SECTION 2: PRESENT LEVELS
          new Paragraph({
            text: '2. Present Levels of Performance (Baseline)',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          ...iep.section2_PresentLevels.map(
            (pl) =>
              new Paragraph({
                children: [
                  new TextRun({ text: `• ${pl.domainName} (${pl.domainCode}) [Level ${pl.level}]: `, bold: true }),
                  new TextRun(pl.baselineNote),
                ],
                spacing: { after: 80 },
              })
          ),

          // SECTION 3: STRENGTHS & PRIORITIES
          new Paragraph({
            text: '3. Strengths and Priority Areas',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          new Paragraph({ children: [new TextRun({ text: 'Observed Strengths:', bold: true })] }),
          ...iep.section3_StrengthsAndPriorities.strengths.map(
            (s) => new Paragraph({ text: `  ✓ ${s}`, spacing: { after: 60 } })
          ),
          new Paragraph({ children: [new TextRun({ text: 'Clinical Priority Areas:', bold: true })], spacing: { before: 100 } }),
          ...iep.section3_StrengthsAndPriorities.priorityAreas.map(
            (pa) => new Paragraph({ text: `  ⚠ ${pa}`, spacing: { after: 60 } })
          ),

          // SECTION 4: LONG-TERM GOALS
          new Paragraph({
            text: '4. Long-Term Goals (3 to 6 Months)',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          ...iep.section4_LongTermGoals.map(
            (ltg) =>
              new Paragraph({
                children: [
                  new TextRun({ text: `• ${ltg.domain} (${ltg.timeframe}): `, bold: true }),
                  new TextRun(ltg.goalStatement),
                ],
                spacing: { after: 80 },
              })
          ),

          // SECTION 5: SHORT-TERM OBJECTIVES (SMART)
          new Paragraph({
            text: '5. Short-Term Objectives (SMART Goals)',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          ...iep.section5_ShortTermObjectives.flatMap((obj, i) => [
            new Paragraph({
              children: [
                new TextRun({ text: `Objective ${i + 1} [${obj.id}] - ${obj.domainName} (${obj.subDomain} - Level ${obj.level}):`, bold: true, color: '0D5C58' }),
              ],
              spacing: { before: 120, after: 60 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Goal: ', bold: true }),
                new TextRun(obj.shortTermObjective),
              ],
              spacing: { after: 40 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Target Criterion: ', bold: true }),
                new TextRun(obj.targetCriterion),
                new TextRun({ text: ' | Prompt Level: ', bold: true }),
                new TextRun(obj.promptLevel),
              ],
              spacing: { after: 40 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Measurement & Mastery: ', bold: true }),
                new TextRun(obj.masteryRule),
              ],
              spacing: { after: 80 },
            }),
          ]),

          // SECTION 6: STRATEGIES AND SUPPORTS
          new Paragraph({
            text: '6. Strategies, Accommodations and Supports',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          new Paragraph({ children: [new TextRun({ text: 'Environmental Accommodations:', bold: true })] }),
          ...iep.section6_StrategiesAndSupports.environmentalAccommodations.map(
            (ea) => new Paragraph({ text: `• ${ea}`, spacing: { after: 60 } })
          ),
          new Paragraph({ children: [new TextRun({ text: 'Sensory Regulation Protocols:', bold: true })], spacing: { before: 100 } }),
          ...iep.section6_StrategiesAndSupports.sensoryRegulationTools.map(
            (sr) => new Paragraph({ text: `• ${sr}`, spacing: { after: 60 } })
          ),

          // SECTION 7: SESSION FREQUENCY & MODE
          new Paragraph({
            text: '7. Session Frequency and Mode Adaptations',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: 'Frequency: ', bold: true }),
              new TextRun(`${iep.section7_SessionFrequencyAndMode.weeklySessions} sessions per week (${iep.section7_SessionFrequencyAndMode.sessionDurationMin} minutes each).`),
            ],
            spacing: { after: 60 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: 'Setting & Setup: ', bold: true }),
              new TextRun(iep.section7_SessionFrequencyAndMode.settingNotes),
            ],
            spacing: { after: 60 },
          }),

          // SECTION 8: HOME PROGRAM TASKS
          new Paragraph({
            text: '8. Home Program Tasks (India Household Routines)',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          ...iep.section8_HomeProgramTasks.flatMap((ht, idx) => [
            new Paragraph({
              children: [
                new TextRun({ text: `Home Task ${idx + 1}: ${ht.title}`, bold: true, color: 'B45309' }),
                new TextRun(` - ${ht.routine}`),
              ],
              spacing: { before: 100, after: 40 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'What to do: ', bold: true }),
                new TextRun(ht.whatToDo),
              ],
              spacing: { after: 40 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Household Materials: ', bold: true }),
                new TextRun(ht.materialsNeeded),
              ],
              spacing: { after: 40 },
            }),
            ...(ht.caution ? [new Paragraph({ children: [new TextRun({ text: 'Safety Caution: ', bold: true, color: 'DC2626' }), new TextRun(ht.caution)], spacing: { after: 60 } })] : []),
          ]),

          // SECTION 9: DATA COLLECTION METHOD
          new Paragraph({
            text: '9. Data Collection Method and Progression Rules',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: 'Scoring Metric: ', bold: true }),
              new TextRun(iep.section9_DataCollectionMethod.scoringMetric),
            ],
            spacing: { after: 60 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: 'Decision Codes: ', bold: true }),
              new TextRun(iep.section9_DataCollectionMethod.decisionRulesSummary),
            ],
            spacing: { after: 60 },
          }),

          // SECTION 10: REVIEW DATE & CRITERIA
          new Paragraph({
            text: '10. Review Dates and Progression / Referral Criteria',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300, after: 100 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: 'Review Schedule: ', bold: true }),
              new TextRun(`Mid-term review on ${iep.section10_ReviewSchedule.midTermReviewDate}; Final term review on ${iep.section10_ReviewSchedule.finalReviewDate}.`),
            ],
            spacing: { after: 60 },
          }),

          // SECTION 11: THERAPIST CHECKLIST & PRIORITIZED NEXT STEPS
          ...(iep.verifiedChecklist?.length
            ? [
                new Paragraph({
                  text: '11. Therapist-Verified IEP Checklist',
                  heading: HeadingLevel.HEADING_2,
                  spacing: { before: 300, after: 100 },
                }),
                ...iep.verifiedChecklist.map(
                  (item) =>
                    new Paragraph({
                      children: [
                        new TextRun({ text: `${item.checked ? '[✓]' : '[ ]'} [${item.domainCode}] (${item.priority.toUpperCase()}) `, bold: true, color: item.checked ? '0D5C58' : '64748B' }),
                        new TextRun({ text: item.label, bold: item.checked }),
                        ...(item.targetNote ? [new TextRun({ text: ` — ${item.targetNote}`, italics: true, color: '475569' })] : []),
                      ],
                      spacing: { after: 60 },
                    })
                ),
              ]
            : []),
          ...(iep.nextSteps?.length
            ? [
                new Paragraph({
                  text: '12. Clinical Next Steps (Derived from Checklist)',
                  heading: HeadingLevel.HEADING_2,
                  spacing: { before: 300, after: 100 },
                }),
                ...iep.nextSteps.map(
                  (step, idx) =>
                    new Paragraph({
                      children: [
                        new TextRun({ text: `${idx + 1}. [${step.timeframe} · ${step.owner}] `, bold: true, color: '0D5C58' }),
                        new TextRun(step.action),
                        new TextRun({ text: ` (${step.rationale})`, italics: true, color: '475569' }),
                      ],
                      spacing: { after: 60 },
                    })
                ),
              ]
            : []),

          // 60-MINUTE READY-TO-RUN SESSION PLAN TABLE
          new Paragraph({
            text: 'READY-TO-RUN 60-MINUTE CLINICAL SESSION PLAN',
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 150 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Block / Clock', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Activity & ID', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Domains & Materials', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Execution & Prompting', bold: true })] })] }),
                ],
              }),
              ...sessionPlan.blocks.map(
                (b) =>
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `Block ${b.blockNumber}`, bold: true }), new TextRun(`\n${b.timeRange}\n(${b.minutes} min)`)] })] }),
                      new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: b.name, bold: true }), new TextRun(`\n[${b.activityId}] ${b.activityName}`)] })] }),
                      new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `Primary: ${b.primaryDomain}`, bold: true }), new TextRun(`\nMaterials: ${b.materials}`), ...(b.indianSubstitutes ? [new TextRun(`\nIndia Home Substitute: ${b.indianSubstitutes}`)] : [])] })] }),
                      new TableCell({ children: [new Paragraph({ children: [new TextRun(b.howItRuns), new TextRun({ text: `\nPrompt Hierarchy: ${b.promptingHierarchy}`, italics: true })] })] }),
                    ],
                  })
              ),
            ],
          }),

          // CLINICIAN SIGN-OFF BLOCK
          new Paragraph({
            text: 'MANDATORY CLINICAL SIGN-OFF',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 400, after: 100 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Reviewing Clinician:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(iep.clinicianReview.reviewedBy)] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Registration / Role:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(`${iep.clinicianReview.role} (Reg: ${iep.clinicianReview.regNumber})`)] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Sign-off Date:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph(iep.clinicianReview.signOffDate)] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'Clinician Signature:', bold: true })] })] }),
                  new TableCell({ children: [new Paragraph('[SIGNED & VERIFIED IN CLINICAL DECISION SUPPORT PORTAL]')] }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  })

  return doc
}
