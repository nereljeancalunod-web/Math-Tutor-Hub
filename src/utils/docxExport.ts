import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  PageBreak,
  ShadingType
} from 'docx';
import { HomeworkAssignment } from '../types';

export interface DocxExportOptions {
  includeAnswerKey?: boolean;
  onlyAnswerKey?: boolean;
  tutorBusinessName?: string;
  tutorName?: string;
}

/**
 * Builds and downloads a professional Word (.docx) file for the given HomeworkAssignment.
 */
export async function exportHomeworkToWordFile(
  assignment: HomeworkAssignment,
  options: DocxExportOptions = {}
): Promise<void> {
  const {
    includeAnswerKey = true,
    onlyAnswerKey = false,
    tutorBusinessName = 'TutorFlow Academy',
    tutorName = 'Private Tutor',
  } = options;

  const children: (Paragraph | Table)[] = [];

  const accentColor = '4F46E5'; // Indigo-600
  const darkTextColor = '0F172A'; // Slate-900
  const mutedTextColor = '64748B'; // Slate-500
  const lightBgColor = 'F8FAFC'; // Slate-50

  // 1. Header Information Table
  const headerCells = [
    new TableCell({
      width: { size: 70, type: WidthType.PERCENTAGE },
      margins: { top: 120, bottom: 120, left: 140, right: 140 },
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
      },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text: tutorBusinessName.toUpperCase(),
              bold: true,
              size: 20, // 10pt
              color: accentColor,
              font: 'Calibri',
            }),
          ],
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: onlyAnswerKey
                ? `${assignment.title} - SOLUTIONS & ANSWER KEY`
                : assignment.title,
              bold: true,
              size: 32, // 16pt
              color: darkTextColor,
              font: 'Calibri',
            }),
          ],
          spacing: { after: 80 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'Subject: ', bold: true, size: 20, font: 'Calibri' }),
            new TextRun({ text: `${assignment.subject}    `, size: 20, font: 'Calibri' }),
            new TextRun({ text: 'Student: ', bold: true, size: 20, font: 'Calibri' }),
            new TextRun({
              text: `${assignment.studentName}${assignment.studentGrade ? ` (${assignment.studentGrade})` : ''}    `,
              size: 20,
              font: 'Calibri',
            }),
            new TextRun({ text: 'Tutor: ', bold: true, size: 20, font: 'Calibri' }),
            new TextRun({ text: tutorName, size: 20, font: 'Calibri' }),
          ],
          spacing: { after: 60 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'Reference Book: ', bold: true, size: 19, color: '334155', font: 'Calibri' }),
            new TextRun({
              text: assignment.bookName + (assignment.bookUnitOrChapter ? ` (${assignment.bookUnitOrChapter})` : ''),
              italics: true,
              size: 19,
              color: '334155',
              font: 'Calibri',
            }),
          ],
        }),
      ],
    }),
    new TableCell({
      width: { size: 30, type: WidthType.PERCENTAGE },
      margins: { top: 120, bottom: 120, left: 140, right: 140 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
      },
      shading: {
        fill: lightBgColor,
        type: ShadingType.CLEAR,
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: 'SCORE & MARKS',
              bold: true,
              size: 18,
              color: mutedTextColor,
              font: 'Calibri',
            }),
          ],
          spacing: { after: 60 },
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: '______ / ' + (assignment.totalPoints || 50),
              bold: true,
              size: 28,
              color: darkTextColor,
              font: 'Calibri',
            }),
          ],
          spacing: { after: 60 },
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: `Assigned: ${assignment.dateAssigned || 'Today'}  |  Due: ${assignment.dueDate || 'Next Class'}`,
              size: 17,
              color: mutedTextColor,
              font: 'Calibri',
            }),
          ],
        }),
      ],
    }),
  ];

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: accentColor },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
    },
    rows: [
      new TableRow({
        children: headerCells,
      }),
    ],
  });

  children.push(headerTable);

  // Divider spacing
  children.push(
    new Paragraph({
      spacing: { before: 120, after: 80 },
    })
  );

  // 2. Instructions Box (if student worksheet or combined)
  if (!onlyAnswerKey) {
    const instructionsText =
      assignment.instructions ||
      'Please read each question carefully. Show all necessary algebraic steps and calculations in the workspace provided. Box or underline your final answer. Clearly state units where applicable.';

    const instructionBox = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        left: { style: BorderStyle.SINGLE, size: 4, color: accentColor },
        right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              shading: { fill: lightBgColor, type: ShadingType.CLEAR },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: 'GENERAL INSTRUCTIONS: ',
                      bold: true,
                      size: 20,
                      color: accentColor,
                      font: 'Calibri',
                    }),
                    new TextRun({
                      text: instructionsText,
                      size: 20,
                      color: '334155',
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

    children.push(instructionBox);
    children.push(new Paragraph({ spacing: { before: 140, after: 80 } }));
  }

  // 3. Questions by Topic
  if (!onlyAnswerKey) {
    // Group questions by topic
    const topicMap: Record<string, typeof assignment.questions> = {};
    for (const q of assignment.questions) {
      const tName = q.topicName || 'General Problems';
      if (!topicMap[tName]) topicMap[tName] = [];
      topicMap[tName].push(q);
    }

    let sectionIdx = 1;
    for (const [topicName, questions] of Object.entries(topicMap)) {
      // Section Heading
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
          children: [
            new TextRun({
              text: `SECTION ${sectionIdx}: ${topicName.toUpperCase()}`,
              bold: true,
              size: 24, // 12pt
              color: accentColor,
              font: 'Calibri',
            }),
            new TextRun({
              text: ` (${questions.length} Items)`,
              size: 20,
              color: mutedTextColor,
              font: 'Calibri',
            }),
          ],
        })
      );
      sectionIdx++;

      // Each Question
      for (const q of questions) {
        // Question header & text
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun({
                text: `${q.questionNumber}. `,
                bold: true,
                size: 22, // 11pt
                color: darkTextColor,
                font: 'Calibri',
              }),
              new TextRun({
                text: q.questionText,
                size: 22,
                color: darkTextColor,
                font: 'Calibri',
              }),
              new TextRun({
                text: `   [${q.points || 4} pts]`,
                bold: true,
                size: 19,
                color: accentColor,
                font: 'Calibri',
              }),
              ...(q.difficulty
                ? [
                    new TextRun({
                      text: `  (${q.difficulty})`,
                      italics: true,
                      size: 18,
                      color: mutedTextColor,
                      font: 'Calibri',
                    }),
                  ]
                : []),
            ],
          })
        );

        // Sub-questions (if any)
        if (q.subQuestions && q.subQuestions.length > 0) {
          for (const sub of q.subQuestions) {
            children.push(
              new Paragraph({
                indent: { left: 400 },
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({
                    text: sub,
                    size: 21,
                    color: '1E293B',
                    font: 'Calibri',
                  }),
                ],
              })
            );
          }
        }

        // Book reference citation note (small italics)
        if (q.bookCitation) {
          children.push(
            new Paragraph({
              indent: { left: 400 },
              spacing: { before: 40, after: 60 },
              children: [
                new TextRun({
                  text: `Ref: ${q.bookCitation}`,
                  italics: true,
                  size: 17,
                  color: '94A3B8',
                  font: 'Calibri',
                }),
              ],
            })
          );
        }

        // Student Working Space Box
        // Provide an empty bordered cell representing clean scratchpad / calculation area
        const spaceLines = q.answerSpaceLines || 5;
        const emptyParagraphs: Paragraph[] = [
          new Paragraph({
            children: [
              new TextRun({
                text: 'Show your work here:',
                italics: true,
                size: 17,
                color: 'CBD5E1',
                font: 'Calibri',
              }),
            ],
          }),
        ];

        for (let i = 0; i < spaceLines; i++) {
          emptyParagraphs.push(
            new Paragraph({
              spacing: { after: 140 },
              children: [new TextRun({ text: '', size: 20 })],
            })
          );
        }

        emptyParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: 'Final Answer: _____________________________________',
                bold: true,
                size: 20,
                color: '334155',
                font: 'Calibri',
              }),
            ],
          })
        );

        const workSpaceTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.DOTTED, size: 1, color: 'CBD5E1' },
            bottom: { style: BorderStyle.SINGLE, size: 1, color: '94A3B8' },
            left: { style: BorderStyle.DOTTED, size: 1, color: 'CBD5E1' },
            right: { style: BorderStyle.DOTTED, size: 1, color: 'CBD5E1' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  children: emptyParagraphs,
                }),
              ],
            }),
          ],
        });

        children.push(workSpaceTable);
        children.push(new Paragraph({ spacing: { after: 120 } }));
      }
    }
  }

  // 4. Answer Key & Worked Solutions (if requested)
  if (includeAnswerKey || onlyAnswerKey) {
    // If we already printed questions, put a clean Page Break before the Answer Key
    if (!onlyAnswerKey) {
      children.push(
        new Paragraph({
          children: [new PageBreak()],
        })
      );
    }

    // Solutions Header
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: 'TEACHER EDITION & ANSWER KEY',
            bold: true,
            size: 28, // 14pt
            color: '0F766E', // Teal-700
            font: 'Calibri',
          }),
        ],
      })
    );

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: `Step-by-Step Worked Solutions for ${assignment.title}`,
            italics: true,
            size: 20,
            color: mutedTextColor,
            font: 'Calibri',
          }),
        ],
      })
    );

    // Group questions by topic or list sequentially
    for (const q of assignment.questions) {
      const solutionChildren: Paragraph[] = [
        new Paragraph({
          spacing: { before: 60, after: 40 },
          children: [
            new TextRun({
              text: `Question ${q.questionNumber} (${q.topicName || 'General'}): `,
              bold: true,
              size: 21,
              color: '0F172A',
              font: 'Calibri',
            }),
            new TextRun({
              text: q.questionText,
              size: 20,
              color: '334155',
              font: 'Calibri',
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 40, after: 60 },
          children: [
            new TextRun({
              text: 'FINAL ANSWER: ',
              bold: true,
              size: 21,
              color: '047857', // Emerald-700
              font: 'Calibri',
            }),
            new TextRun({
              text: q.answer || 'Refer to worked solution.',
              bold: true,
              size: 21,
              color: '065F46',
              font: 'Calibri',
            }),
          ],
        }),
      ];

      // Step by step steps
      if (q.stepByStepSolution) {
        solutionChildren.push(
          new Paragraph({
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: 'Worked Solution Steps:',
                bold: true,
                size: 19,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          })
        );

        const steps = q.stepByStepSolution.split('\n').filter((s) => s.trim().length > 0);
        for (const step of steps) {
          solutionChildren.push(
            new Paragraph({
              indent: { left: 240 },
              spacing: { before: 20, after: 20 },
              children: [
                new TextRun({
                  text: step,
                  size: 20,
                  color: '1E293B',
                  font: 'Calibri',
                }),
              ],
            })
          );
        }
      }

      if (q.bookCitation) {
        solutionChildren.push(
          new Paragraph({
            spacing: { before: 40, after: 20 },
            children: [
              new TextRun({
                text: `Textbook Reference: ${q.bookCitation}`,
                italics: true,
                size: 18,
                color: '64748B',
                font: 'Calibri',
              }),
            ],
          })
        );
      }

      const solutionBox = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
          bottom: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
          left: { style: BorderStyle.SINGLE, size: 3, color: '0D9488' },
          right: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                shading: { fill: 'F0FDFA', type: ShadingType.CLEAR }, // Mint-50
                children: solutionChildren,
              }),
            ],
          }),
        ],
      });

      children.push(solutionBox);
      children.push(new Paragraph({ spacing: { after: 80 } }));
    }
  }

  // 5. Build Document
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720, // 0.5 in
              bottom: 720,
              left: 720,
              right: 720,
            },
          },
        },
        children,
      },
    ],
  });

  // 6. Generate Blob and Trigger Browser Download
  const blob = await Packer.toBlob(doc);
  const cleanTitle = (assignment.title || 'Homework')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_');
  const studentClean = (assignment.studentName || 'Student').replace(/[^a-zA-Z0-9_-]/g, '_');
  const suffix = onlyAnswerKey ? '_Solutions_Key' : includeAnswerKey ? '_With_Solutions' : '_Worksheet';
  const fileName = `${cleanTitle}_${studentClean}${suffix}.docx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
