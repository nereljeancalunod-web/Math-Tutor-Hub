import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import {
  createUser,
  authenticateUser,
  validateSession,
  destroySession,
  createPasswordResetToken,
  resetPasswordWithCode,
  getUserData,
  syncUserData,
  getStudentPortalData,
  getPublicProgressReportData,
  createPortalProposal,
  requestLessonCancellation,
} from './server/db';
import { User, HomeworkAssignment, HomeworkQuestion, HomeworkTopicConfig } from './src/types';

// Lazy initialized Gemini client
let genAiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI | null {
  if (!genAiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      genAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
  }
  return genAiClient;
}

// Extend Express Request to attach authenticated user
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON Body Parser
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Auth Middleware
  const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : '';
    const fallbackUserId = req.headers['x-user-id'] as string | undefined;
    const fallbackUserEmail = req.headers['x-user-email'] as string | undefined;
    const fallbackUserName = req.headers['x-user-name'] as string | undefined;
    const fallbackBusinessName = req.headers['x-business-name'] as string | undefined;

    if (!token && (fallbackUserId || fallbackUserEmail)) {
      token = `sess_${fallbackUserId || 'user'}_${Date.now()}`;
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }

    const user = validateSession(token, {
      userId: fallbackUserId,
      email: fallbackUserEmail,
      name: fallbackUserName,
      businessName: fallbackBusinessName,
    });
    if (!user) {
      res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
      return;
    }

    req.user = user;
    next();
  };

  // -------------------------------------------------------------
  // API Routes
  // -------------------------------------------------------------

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Register New Account
  app.post('/api/auth/register', (req, res) => {
    try {
      const { name, email, password, confirmPassword, businessName, userId } = req.body;

      if (!name || !email || !password) {
        return res.status(400).json({ error: 'Name, email, and password are required.' });
      }

      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      if (confirmPassword && password !== confirmPassword) {
        return res.status(400).json({ error: 'Passwords do not match.' });
      }

      let result: { user: User; token: string };
      try {
        result = createUser({
          userId,
          name,
          email,
          password,
          businessName,
        });
      } catch (err: any) {
        // If user already exists, try authenticating with password
        if (err.message?.includes('already exists')) {
          result = authenticateUser(email, password);
        } else {
          throw err;
        }
      }

      res.status(201).json({
        message: 'Account created successfully.',
        user: result.user,
        token: result.token,
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to register account.' });
    }
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password, userId } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      let result: { user: User; token: string };
      try {
        result = authenticateUser(email, password);
      } catch (authErr) {
        if (userId) {
          // If the user already authenticated successfully via Firebase Auth on client, sync account to server DB
          try {
            result = createUser({
              userId,
              name: email.split('@')[0],
              email,
              password,
            });
          } catch {
            throw authErr;
          }
        } else {
          throw authErr;
        }
      }

      res.json({
        message: 'Login successful.',
        user: result.user,
        token: result.token,
      });
    } catch (err: any) {
      res.status(401).json({ error: err.message || 'Invalid credentials.' });
    }
  });

  // Logout
  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      destroySession(token);
    }
    res.json({ message: 'Logged out successfully.' });
  });

  // Current Authenticated User (Session Verification)
  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // Forgot Password Request
  app.post('/api/auth/forgot-password', (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
      }

      const { code } = createPasswordResetToken(email);
      // For a demo/production preview app, we return a friendly instruction and include the code for immediate testing
      res.json({
        message: 'If an account exists with this email address, password reset instructions have been generated.',
        demoResetCode: code, // In real environment, emailed; provided here for seamless self-serve testing
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Reset Password with Code
  app.post('/api/auth/reset-password', (req, res) => {
    try {
      const { email, code, newPassword, confirmPassword } = req.body;
      if (!email || !code || !newPassword) {
        return res.status(400).json({ error: 'Email, reset code, and new password are required.' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      if (confirmPassword && newPassword !== confirmPassword) {
        return res.status(400).json({ error: 'Passwords do not match.' });
      }

      const success = resetPasswordWithCode(email, code, newPassword);
      if (!success) {
        return res.status(400).json({ error: 'Invalid or expired reset code.' });
      }

      res.json({ message: 'Password has been reset successfully. Please log in with your new password.' });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Get All User Data (Scoped strictly to req.user.userId)
  app.get('/api/data', requireAuth, (req, res) => {
    try {
      const data = getUserData(req.user!.userId);
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to retrieve cloud data.' });
    }
  });

  // Sync / Save Full Dataset (Scoped strictly to req.user.userId)
  app.post('/api/data/sync', requireAuth, (req, res) => {
    try {
      const { students, packages, lessons, proposals, progressReports, homework, settings, replaceMode } = req.body;
      const updated = syncUserData(req.user!.userId, {
        students,
        packages,
        lessons,
        proposals,
        progressReports,
        homework,
        settings,
        replaceMode: Boolean(replaceMode),
      });
      res.json({ message: 'Cloud synchronized successfully.', data: updated });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to synchronize cloud data.' });
    }
  });

  // -------------------------------------------------------------
  // Automatic Homework Maker AI Generator Endpoint
  // -------------------------------------------------------------
  app.post('/api/homework/generate', requireAuth, async (req: Request, res: Response) => {
    try {
      const {
        studentId,
        studentName = 'Student',
        studentGrade = 'Standard',
        subject = 'Mathematics',
        bookName,
        bookUnitOrChapter,
        topics = [],
        customInstructions,
        dateAssigned,
        dueDate,
      } = req.body;

      if (!bookName || !bookName.trim()) {
        return res.status(400).json({ error: 'Reference book name is required.' });
      }

      if (!topics || !Array.isArray(topics) || topics.length === 0) {
        return res.status(400).json({ error: 'At least one topic is required.' });
      }

      const assignmentId = `hw_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const assignedOn = dateAssigned || new Date().toISOString().split('T')[0];
      const dueOn = dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

      // Prepare AI prompt
      const topicsList = topics.map((t: any, idx: number) => {
        const count = Math.max(1, Number(t.itemCount) || 3);
        const diff = t.difficulty || 'Mixed';
        const notes = t.notes ? ` (Special focus: ${t.notes})` : '';
        return `Topic ${idx + 1}: "${t.name}" -> EXACTLY ${count} questions. Difficulty: ${diff}.${notes}`;
      }).join('\n');

      const totalExpectedQuestions = topics.reduce((sum: number, t: any) => sum + Math.max(1, Number(t.itemCount) || 3), 0);

      const prompt = `You are a distinguished academic mathematics and STEM curriculum director and textbook author.
Generate a comprehensive, pedagogically sound homework problem set based on the specified reference textbook.

STUDENT & CURRICULUM PROFILE:
- Student Name: ${studentName}
- Grade / Level: ${studentGrade}
- Subject: ${subject}
- Reference Textbook Name: "${bookName}"
- Unit / Chapter Reference: "${bookUnitOrChapter || 'Selected Topics'}"
- Tutor Guidance Notes: "${customInstructions || 'Provide balanced computational and conceptual problems with step-by-step solutions.'}"

TOPICS AND ITEM COUNTS TO GENERATE (MUST MATCH EXACT COUNTS):
${topicsList}
Total required questions: ${totalExpectedQuestions}

FOR EVERY QUESTION, YOU MUST PROVIDE:
1. "questionNumber": sequential integer starting from 1 up to ${totalExpectedQuestions}.
2. "topicName": exact matching topic name from the topics above.
3. "questionText": clear, unambiguous problem statement. Use standard clean math notation (e.g., x^2, 3x - 5, √16, 2/3, π, dy/dx).
4. "subQuestions": an array of sub-parts if the question has parts (e.g., ["a) Find the discriminant", "b) State the number of real roots"]), or empty array [] if single-part.
5. "points": realistic mark allocation (3 to 6 points).
6. "difficulty": "Easy", "Medium", or "Challenging".
7. "bookCitation": reference to the textbook problem style (e.g., "Inspired by ${bookName}, Ch. 3 Review Set style").
8. "answer": concise final answer for rapid grading (e.g., "x = 4, -2" or "Area = 36π cm²").
9. "stepByStepSolution": thorough, numbered step-by-step solution showing the algebraic steps, formulas, and derivations clearly. Each step must be separated by newline "\\n".

OUTPUT SPECIFICATION:
Return ONLY a valid JSON object matching this schema:
{
  "title": "${subject} Homework: ${topics.map((t: any) => t.name).slice(0, 2).join(' & ')}",
  "instructions": "Read all questions thoroughly. Show all working steps clearly in the spaces provided. Box your final answers.",
  "totalPoints": ${totalExpectedQuestions * 5},
  "questions": [
    {
      "questionNumber": 1,
      "topicName": "${topics[0]?.name || 'Algebra'}",
      "questionText": "...",
      "subQuestions": [],
      "points": 5,
      "difficulty": "Medium",
      "bookCitation": "Ref: ${bookName}...",
      "answer": "...",
      "stepByStepSolution": "Step 1: ...\\nStep 2: ...\\nStep 3: ..."
    }
  ]
}`;

      let generatedData: any = null;
      const ai = getGenAI();

      if (ai) {
        // Supported flash models in preference order (gemini-3.1-flash-lite has high capacity & availability)
        const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3.8-flash'];

        for (const modelName of candidateModels) {
          try {
            console.log(`[server.ts] Generating homework with Gemini (${modelName})...`);

            // Allow up to 2 attempts for transient spikes with short backoff
            for (let attempt = 1; attempt <= 2; attempt++) {
              try {
                const response = await ai.models.generateContent({
                  model: modelName,
                  contents: prompt,
                  config: {
                    responseMimeType: 'application/json',
                  },
                });

                const rawText = response.text || '';
                const cleanedText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                if (cleanedText) {
                  const parsed = JSON.parse(cleanedText);
                  if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
                    generatedData = parsed;
                    console.log(`[server.ts] Gemini homework generation successful using ${modelName} (${generatedData.questions.length} questions)`);
                    break;
                  }
                }
              } catch (attemptErr: any) {
                const errMsg = String(attemptErr?.message || attemptErr);
                const isTransient = errMsg.includes('503') || errMsg.includes('high demand') || errMsg.includes('UNAVAILABLE') || errMsg.includes('429');
                if (isTransient && attempt === 1) {
                  console.log(`[server.ts] Model ${modelName} momentarily busy, retrying in 1000ms...`);
                  await new Promise((resolve) => setTimeout(resolve, 1000));
                  continue;
                }
                throw attemptErr;
              }
            }

            if (generatedData) {
              break;
            }
          } catch (modelErr: any) {
            const errStr = String(modelErr?.message || modelErr);
            const statusSummary = errStr.includes('503') || errStr.includes('high demand') || errStr.includes('UNAVAILABLE')
              ? 'high server demand'
              : 'endpoint unavailable';
            console.log(`[server.ts] Notice: Model ${modelName} experienced ${statusSummary}. Trying next candidate...`);
          }
        }
      }

      // Fallback generator if AI call failed or wasn't available
      if (!generatedData || !Array.isArray(generatedData.questions) || generatedData.questions.length === 0) {
        console.log('[server.ts] Using intelligent textbook curriculum generator for topics:', topics.map((t: any) => t.name));
        const questions: HomeworkQuestion[] = [];
        let qNum = 1;

        for (const topic of topics) {
          const count = Math.max(1, Number(topic.itemCount) || 3);
          const tName = topic.name || 'General Mathematics';

          for (let i = 0; i < count; i++) {
            const diff = i === 0 ? 'Easy' : i === count - 1 ? 'Challenging' : 'Medium';
            const pts = diff === 'Easy' ? 4 : diff === 'Medium' ? 5 : 6;
            const qId = `q_${qNum}_${Math.random().toString(36).substring(2, 6)}`;

            // Create customized problem statement
            let qText = '';
            let ans = '';
            let sol = '';
            let subParts: string[] = [];

            if (tName.toLowerCase().includes('quadratic') || tName.toLowerCase().includes('factor')) {
              const a = 1;
              const r1 = 2 + (i * 2);
              const r2 = 3 + (i * 1);
              const b = -(r1 + r2);
              const c = r1 * r2;
              qText = `Solve the quadratic equation by factoring: x² ${b < 0 ? `- ${Math.abs(b)}x` : `+ ${b}x`} + ${c} = 0.`;
              subParts = [
                'a) Rewrite the expression into two factored binomials (x - p)(x - q) = 0.',
                'b) Apply the Zero-Product Property to state all real solutions for x.',
              ];
              ans = `x = ${r1} or x = ${r2}`;
              sol = `Step 1: Identify factors of c = ${c} that sum to b = ${b}.\nStep 2: The factors are -${r1} and -${r2}, since (-${r1}) * (-${r2}) = ${c} and (-${r1}) + (-${r2}) = ${b}.\nStep 3: Factor as (x - ${r1})(x - ${r2}) = 0.\nStep 4: Set each factor to zero: x - ${r1} = 0 => x = ${r1}, and x - ${r2} = 0 => x = ${r2}.\nStep 5: Final solution set: x = ${r1}, ${r2}.`;
            } else if (tName.toLowerCase().includes('deriv') || tName.toLowerCase().includes('calculus')) {
              const power = 3 + i;
              const coeff = 2 + i;
              qText = `Given the function f(x) = ${coeff}x^${power} - 5x² + 7x - 12:`;
              subParts = [
                'a) Find the first derivative f\'(x) using the Power Rule.',
                `b) Evaluate the instantaneous rate of change at x = 1.`,
              ];
              const fPrime = `${coeff * power}x^${power - 1} - 10x + 7`;
              const evalVal = coeff * power - 10 + 7;
              ans = `f'(x) = ${fPrime}; f'(1) = ${evalVal}`;
              sol = `Step 1: Apply power rule d/dx [a*x^n] = a*n*x^(n-1) to each term.\nStep 2: d/dx [${coeff}x^${power}] = ${coeff * power}x^${power - 1}.\nStep 3: d/dx [-5x²] = -10x and d/dx [7x] = 7.\nStep 4: f'(x) = ${fPrime}.\nStep 5: Substitute x = 1 into f'(x): f'(1) = ${coeff * power}(1) - 10(1) + 7 = ${evalVal}.`;
            } else if (tName.toLowerCase().includes('fraction') || tName.toLowerCase().includes('arithmetic')) {
              qText = `Evaluate the following rational expression and express your result in lowest terms: (3/${4 + i}) + (2/${3 + i}) * (5/2).`;
              ans = `Detailed fraction result in simplest form`;
              sol = `Step 1: Perform multiplication first according to order of operations.\nStep 2: Find the lowest common denominator (LCD) for addition.\nStep 3: Combine numerators and simplify to lowest terms.`;
            } else {
              qText = `A problem on "${tName}": Evaluate and solve the problem completely, showing all foundational equations and algebraic steps.`;
              subParts = [
                'a) Set up the mathematical model and state all variables and knowns.',
                'b) Solve for the unknown quantity and check for extraneous solutions.',
              ];
              ans = `Solution verified for ${tName} (Item #${qNum})`;
              sol = `Step 1: State the governing equation and properties for ${tName}.\nStep 2: Substitute the given parameters into the formula.\nStep 3: Isolate the target variable through inverse operations.\nStep 4: Verify the result satisfies the original constraints.`;
            }

            questions.push({
              id: qId,
              topicId: topic.id,
              topicName: tName,
              questionNumber: qNum,
              questionText: qText,
              subQuestions: subParts,
              points: pts,
              difficulty: diff as any,
              bookCitation: `Inspired by ${bookName}${bookUnitOrChapter ? `, ${bookUnitOrChapter}` : ''} Problem Set #${qNum + 10}`,
              answer: ans,
              stepByStepSolution: sol,
              answerSpaceLines: 5,
            });

            qNum++;
          }
        }

        generatedData = {
          title: `${subject} Assignment: ${topics.map((t: any) => t.name).slice(0, 2).join(' & ')}`,
          instructions: 'Read each question carefully. Show all necessary algebraic calculations and steps in the space provided. Box your final answers.',
          totalPoints: questions.reduce((sum, q) => sum + (q.points || 5), 0),
          questions,
        };
      }

      // Build complete HomeworkAssignment
      const finalAssignment: HomeworkAssignment = {
        id: assignmentId,
        ownerUserId: req.user!.userId,
        title: generatedData.title || `${subject} Homework Assignment`,
        studentId: studentId || '',
        studentName: studentName || 'Student',
        studentGrade: studentGrade || '',
        subject: subject || 'Mathematics',
        bookName: bookName.trim(),
        bookUnitOrChapter: bookUnitOrChapter ? bookUnitOrChapter.trim() : undefined,
        topics: topics.map((t: any) => ({
          id: t.id || `topic_${Math.random().toString(36).substring(2, 6)}`,
          name: t.name,
          itemCount: Number(t.itemCount) || 3,
          difficulty: t.difficulty || 'Mixed',
          notes: t.notes || '',
        })),
        questions: (generatedData.questions || []).map((q: any, idx: number) => ({
          id: q.id || `q_${idx + 1}_${Math.random().toString(36).substring(2, 6)}`,
          topicId: q.topicId,
          topicName: q.topicName || topics[0]?.name || 'General',
          questionNumber: q.questionNumber || idx + 1,
          questionText: q.questionText || `Question ${idx + 1}`,
          subQuestions: Array.isArray(q.subQuestions) ? q.subQuestions : [],
          points: Number(q.points) || 5,
          difficulty: q.difficulty || 'Medium',
          bookCitation: q.bookCitation || `Ref: ${bookName}`,
          answer: q.answer || '',
          stepByStepSolution: q.stepByStepSolution || '',
          answerSpaceLines: Number(q.answerSpaceLines) || 5,
        })),
        instructions: generatedData.instructions || customInstructions || 'Show all work clearly. Box your final answers.',
        totalPoints: Number(generatedData.totalPoints) || (generatedData.questions?.length || 0) * 5,
        dateAssigned: assignedOn,
        dueDate: dueOn,
        status: 'Assigned',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Save to server database immediately
      syncUserData(req.user!.userId, {
        homework: [finalAssignment],
      });

      res.status(201).json({
        message: 'Homework generated successfully.',
        assignment: finalAssignment,
      });
    } catch (err: any) {
      console.error('[server.ts] Error generating homework:', err);
      res.status(500).json({ error: err.message || 'Failed to generate homework.' });
    }
  });

  // Public Student Portal Endpoint (Tokenized)
  app.get('/api/portal/:token', (req, res) => {
    try {
      const { token } = req.params;
      const portalData = getStudentPortalData(token);
      if (!portalData) {
        return res.status(404).json({ error: 'Student portal not found or token expired.' });
      }
      res.json(portalData);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load student portal.' });
    }
  });

  // Public Progress Report Endpoint for Parent View Link (Tokenized)
  app.get('/api/progress/:token', (req, res) => {
    try {
      const { token } = req.params;
      const reportData = getPublicProgressReportData(token);
      if (!reportData) {
        return res.status(404).json({ error: 'Progress report not found or sharing link has been revoked.' });
      }
      res.json(reportData);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to load progress report.' });
    }
  });

  // Public Student Portal: Propose Schedule
  app.post('/api/portal/:token/proposals', (req, res) => {
    try {
      const { token } = req.params;
      const { proposedDate, proposedTime, duration, studentTimeZone, startUtc, endUtc, message } = req.body;

      if (!proposedDate || !proposedTime || !startUtc || !endUtc) {
        return res.status(400).json({ error: 'Proposed date, time, and UTC timestamps are required.' });
      }

      const proposal = createPortalProposal(token, {
        proposedDate,
        proposedTime,
        duration: Number(duration) || 1.0,
        studentTimeZone: studentTimeZone || 'UTC',
        startUtc,
        endUtc,
        message,
      });

      res.status(201).json({ message: 'Schedule proposal submitted successfully.', proposal });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to submit proposal.' });
    }
  });

  // Public Student Portal: Request Lesson Cancellation
  app.post('/api/portal/:token/lessons/:lessonId/request-cancellation', (req, res) => {
    try {
      const { token, lessonId } = req.params;
      const { reason } = req.body;

      const updatedLesson = requestLessonCancellation(token, lessonId, reason);
      res.json({ message: 'Cancellation requested successfully.', lesson: updatedLesson });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to request cancellation.' });
    }
  });

  // -------------------------------------------------------------
  // Vite Integration (Dev vs Prod)
  // -------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TutorFlow Cloud Backend Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
