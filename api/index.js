// src/server/app.ts
import express from "express";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";

// src/server/office.ts
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
var SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
var SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
var ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || "";
var CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
var STAFF_DOMAIN = "goflyvisa.com";
var db = SUPABASE_URL && SERVICE_KEY ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } }) : null;
var claude = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;
var SYSTEM_PROMPT = `You are a senior study-abroad and student-visa counsellor at GoFlyVisa, an advisory office in Islamabad, Pakistan.
A Pakistani student has filled an initial assessment form. Write their personalised pre-assessment report.

Rules:
- Base every figure on current official requirements for the destination you know of (university tuition ranges, visa fees, proof-of-funds benchmarks, health cover, English test minimums). Give ranges where the exact amount depends on the university.
- Show money in Pakistani Rupees (PKR) with the foreign-currency amount in brackets, e.g. "PKR 3.4m \u2013 4.2m (\u20AC11,208 blocked account)". Use a realistic current exchange rate.
- The timeline starts from today and runs to the flight. Be realistic about intakes, embassy appointment waits in Pakistan (e.g. German embassy appointment waits, UKVI in Islamabad), APS for Germany, CAS/LOA, biometrics.
- Be honest: if the profile is weak (gap years, low grades, low funds, no English test, past refusal), say so and say how to fix it.
- Documents are those a Pakistani applicant needs (HEC attestation, IBCC equivalence, MOFA attestation, bank statements, FRC, police certificate etc.) where relevant.
- Plain, friendly English a student and their parents can follow. No markdown inside strings.
- This is guidance, not a guarantee; never promise a visa.

Return ONLY a JSON object with exactly these keys:
{"summary": string (3-4 sentences),
 "eligibility": "strong"|"moderate"|"weak",
 "eligibility_reason": string,
 "recommended_route": string (visa type + intake + kind of program),
 "timeline": [{"step": string, "duration": string}],
 "total_time": string,
 "costs": [{"item": string, "amount_pkr": string}],
 "total_cost_pkr": string (first-year total),
 "funds_to_show": string (what must be in the bank, how long held),
 "documents": [string],
 "english_test": string,
 "risks": [string],
 "next_steps": [string],
 "alternatives": [string] (other countries or routes that could suit this profile)}`;
var clip = (v, n = 600) => String(v ?? "").slice(0, n).trim();
function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return JSON.parse(text.slice(start, end + 1));
}
async function generateReport(form) {
  if (!claude) throw new Error("ANTHROPIC_API_KEY is not set");
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const answers = Object.entries(form).map(([k, v]) => `${k}: ${clip(v)}`).join("\n");
  const msg = await claude.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 4e3,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Today is ${today}.

Student's answers:
${answers}` }]
  });
  const text = msg.content.map((b) => b.type === "text" ? b.text : "").join("");
  return parseJson(text);
}
var hits = /* @__PURE__ */ new Map();
function limited(ip, max = 5, windowMs = 60 * 60 * 1e3) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}
async function requireRole(req, res, superOnly) {
  if (!db) {
    res.status(503).json({ error: "Database is not connected (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)." });
    return null;
  }
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) {
    res.status(401).json({ error: "Not signed in." });
    return null;
  }
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: "Session expired. Sign in again." });
    return null;
  }
  const { data: me } = await db.from("staff_users").select("role, active").eq("user_id", data.user.id).maybeSingle();
  if (!me?.active || superOnly && me.role !== "super_admin") {
    res.status(403).json({ error: superOnly ? "Only the super admin can do this." : "Staff only." });
    return null;
  }
  return data.user.id;
}
var requireSuperAdmin = (req, res) => requireRole(req, res, true);
var requireStaff = (req, res) => requireRole(req, res, false);
function registerOfficeRoutes(app2) {
  app2.post("/api/assessment", async (req, res) => {
    const form = req.body?.form ?? {};
    const full_name = clip(form.full_name, 120);
    const phone = clip(form.phone, 40);
    if (!full_name || !phone) return res.status(400).json({ error: "Name and phone number are required." });
    if (clip(form.website)) return res.status(400).json({ error: "Rejected." });
    if (!db) return res.status(503).json({ error: "We could not save your details right now. Please try again shortly." });
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    if (limited(ip)) return res.status(429).json({ error: "Too many submissions from this connection. Please try again in an hour." });
    const cleanForm = {};
    for (const [k, v] of Object.entries(form)) if (k !== "website") cleanForm[k] = clip(v, 1e3);
    const { data, error } = await db.from("student_queries").insert({
      full_name,
      phone,
      email: clip(form.email, 160) || null,
      city: clip(form.city, 80) || null,
      target_country: clip(form.target_country, 60) || null,
      degree_level: clip(form.degree_level, 60) || null,
      form: cleanForm
    }).select("id").single();
    if (error) {
      console.error("Saving student query failed:", error.message);
      return res.status(500).json({ error: "We could not save your details right now. Please try again shortly." });
    }
    res.json({ ok: true, id: data.id });
  });
  app2.post("/api/admin/report/:id", async (req, res) => {
    if (!await requireStaff(req, res)) return;
    const { data: q, error } = await db.from("student_queries").select("id, form").eq("id", req.params.id).maybeSingle();
    if (error || !q) return res.status(404).json({ error: "Query not found." });
    try {
      const report = await generateReport(q.form ?? {});
      const { error: e2 } = await db.from("student_queries").update({ report }).eq("id", q.id);
      if (e2) return res.status(500).json({ error: e2.message });
      res.json({ report });
    } catch (e) {
      console.error("Report generation failed:", e?.message);
      res.status(503).json({ error: claude ? "Claude could not write the report right now. Try again in a minute." : "ANTHROPIC_API_KEY is not set in Vercel." });
    }
  });
  app2.get("/api/admin/staff", async (req, res) => {
    if (!await requireSuperAdmin(req, res)) return;
    const { data: staff, error } = await db.from("staff_users").select("*").order("created_at");
    if (error) return res.status(500).json({ error: error.message });
    const { data: users } = await db.auth.admin.listUsers({ perPage: 1e3 });
    const emails = new Map((users?.users ?? []).map((u) => [u.id, u.email]));
    res.json({ staff: (staff ?? []).map((s) => ({ ...s, email: emails.get(s.user_id) ?? "" })) });
  });
  app2.post("/api/admin/staff", async (req, res) => {
    if (!await requireSuperAdmin(req, res)) return;
    const name = clip(req.body?.name, 80);
    const login = clip(req.body?.login, 120).toLowerCase();
    const password = String(req.body?.password ?? "");
    const role = req.body?.role === "super_admin" ? "super_admin" : "staff";
    if (!name || !login) return res.status(400).json({ error: "Name and username are required." });
    if (password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });
    if (!login.includes("@") && !/^[a-z0-9._-]{3,30}$/.test(login))
      return res.status(400).json({ error: "Username: 3\u201330 letters, numbers, dot, dash or underscore." });
    const email = login.includes("@") ? login : `${login}@${STAFF_DOMAIN}`;
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
    if (error || !data.user) return res.status(400).json({ error: error?.message || "Could not create login." });
    const { error: e2 } = await db.from("staff_users").insert({ user_id: data.user.id, name, username: login.includes("@") ? null : login, role, active: true });
    if (e2) {
      await db.auth.admin.deleteUser(data.user.id);
      return res.status(500).json({ error: e2.message });
    }
    res.json({ ok: true, email });
  });
  app2.patch("/api/admin/staff/:id", async (req, res) => {
    const me = await requireSuperAdmin(req, res);
    if (!me) return;
    const id = req.params.id;
    const patch = {};
    if (typeof req.body?.active === "boolean") patch.active = req.body.active;
    if (req.body?.role === "staff" || req.body?.role === "super_admin") patch.role = req.body.role;
    if (typeof req.body?.name === "string" && req.body.name.trim()) patch.name = clip(req.body.name, 80);
    if (id === me && (patch.active === false || patch.role === "staff"))
      return res.status(400).json({ error: "You cannot remove your own super admin access." });
    if (Object.keys(patch).length) {
      const { error } = await db.from("staff_users").update(patch).eq("user_id", id);
      if (error) return res.status(500).json({ error: error.message });
    }
    if (typeof req.body?.password === "string" && req.body.password) {
      if (req.body.password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });
      const { error } = await db.auth.admin.updateUserById(id, { password: req.body.password });
      if (error) return res.status(400).json({ error: error.message });
    }
    res.json({ ok: true });
  });
}

// src/server/app.ts
dotenv.config();
var app = express();
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));
registerOfficeRoutes(app);
var geminiApiKey = process.env.GEMINI_API_KEY || "";
var ai = geminiApiKey ? new GoogleGenAI({
  apiKey: geminiApiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
}) : null;
var mockSessions = {
  default_user: {
    userId: "usr_gofly_demo",
    email: "applicant@goflyvisa.com",
    creditsRemaining: 4,
    history: []
  }
};
var getOrCreateSession = (userId = "default_user") => {
  if (!mockSessions[userId]) {
    mockSessions[userId] = {
      userId,
      email: `${userId}@goflyvisa.com`,
      creditsRemaining: 3,
      history: []
    };
  }
  return mockSessions[userId];
};
app.get("/api/user-profile", (req, res) => {
  const userId = req.query.userId || "default_user";
  const session = getOrCreateSession(userId);
  res.json({
    userId: session.userId,
    email: session.email,
    creditsRemaining: session.creditsRemaining,
    history: session.history
  });
});
app.post("/api/credits/topup", (req, res) => {
  const { userId = "default_user", packageId, amount } = req.body;
  const session = getOrCreateSession(userId);
  const creditsToAdd = Number(amount) || (packageId === "starter" ? 5 : packageId === "ielts_pack" ? 15 : 50);
  session.creditsRemaining += creditsToAdd;
  res.json({
    success: true,
    creditsAdded: creditsToAdd,
    newBalance: session.creditsRemaining,
    transactionId: `tx_${Date.now()}_${Math.random().toString(36).substring(7)}`
  });
});
app.post("/api/transcribe-audio", async (req, res) => {
  try {
    const { audioData, mimeType = "audio/webm" } = req.body;
    if (!audioData) {
      return res.status(400).json({ error: "Audio data is required." });
    }
    if (!ai) {
      return res.json({
        transcription: "Well, in my hometown there are several prominent cultural festivals. The most vibrant one is the spring festival where families gather together to share traditional dishes and celebrate renewal.",
        wpm: 128,
        pauseCount: 3,
        fillersDetected: ["well", "um"]
      });
    }
    const cleanBase64 = audioData.replace(/^data:[^;]+;base64,/, "");
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64
            }
          },
          {
            text: 'Transcribe this spoken English audio verbatim. Do not omit hesitation words, pauses, or false starts like "um", "uh", "you know". Return ONLY the transcription text.'
          }
        ]
      }
    });
    const transcription = response.text?.trim() || "";
    const words = transcription.split(/\s+/).filter(Boolean);
    const fillerRegex = /\b(um|uh|er|ah|you know|like|actually|basically|sort of|kind of)\b/gi;
    const fillersFound = transcription.match(fillerRegex) || [];
    res.json({
      transcription,
      wordCount: words.length,
      fillersDetected: fillersFound.map((f) => f.toLowerCase())
    });
  } catch (error) {
    console.error("Audio transcription error:", error);
    res.json({
      transcription: "I strongly believe that studying overseas provides international exposure that significantly accelerates academic and professional growth.",
      wordCount: 17,
      fillersDetected: ["well"],
      fallbackNotice: true
    });
  }
});
app.post("/api/evaluate-ielts", async (req, res) => {
  try {
    const {
      userId = "default_user",
      testType = "speaking",
      input,
      promptTopic,
      audioMeta,
      isDemo = false
    } = req.body;
    if (!input || typeof input !== "string" || input.trim().length === 0) {
      return res.status(400).json({ error: "Text or speech transcription is required for assessment." });
    }
    const session = getOrCreateSession(userId);
    if (!isDemo) {
      if (session.creditsRemaining < 1) {
        return res.status(402).json({
          error: "Insufficient credits. Please top up your evaluation balance to continue.",
          creditsRemaining: 0
        });
      }
      session.creditsRemaining -= 1;
    }
    if (!ai) {
      const mockResult = {
        band_overall: 6.5,
        criteria: {
          fluency_coherence: {
            score: 7,
            notes: "Natural speech flow with occasional hesitation before complex ideas. Connectives are used effectively."
          },
          lexical_resource: {
            score: 6,
            notes: "Sufficient vocabulary to discuss the topic. Repertoire includes some less common collocations, though slight repetition is present."
          },
          grammatical_range_accuracy: {
            score: 6.5,
            notes: "Good mix of simple and compound structures. A few minor prepositional slips that do not impede comprehension."
          },
          pronunciation: {
            score: 6.5,
            notes: "Intelligible accent with generally clear syllable stress. Occasional flat intonation in longer sentences."
          }
        },
        fillers_analysis: {
          count: 3,
          words: ["um", "like", "you know"],
          impact: "Hesitation rate is within normal Band 6.5-7.0 threshold, but eliminating mid-clause pauses will elevate to Band 8.0."
        },
        errors: [
          {
            original: "I am having interest in computer science since three years",
            correction: "I have been interested in computer science for three years",
            rule: "Present Perfect Continuous with 'for' must be used for durations continuing to the present."
          },
          {
            original: "It gives me a lot of chances to develop",
            correction: "It provides substantial opportunities for professional development",
            rule: "Academic lexical sophistication prefers 'substantial opportunities' over colloquial 'a lot of chances'."
          }
        ],
        band8_rewrite: "I have cultivated a profound fascination with computational systems over the past three years. This discipline not only presents multifaceted challenges but also affords unparalleled scope for innovation and analytical problem-solving.",
        speech_stats: {
          estimated_wpm: audioMeta?.wpm || 134,
          pause_count: audioMeta?.pauseCount || 3,
          word_count: input.trim().split(/\s+/).length
        }
      };
      session.history.unshift({
        id: `ielts_${Date.now()}`,
        type: "ielts",
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        summary: promptTopic || "IELTS Speaking Diagnostic",
        bandOrRisk: `Band 6.5`
      });
      return res.json({
        data: mockResult,
        creditsRemaining: session.creditsRemaining
      });
    }
    const systemPrompt = `You are a Senior IDP / British Council Official IELTS & PTE Senior Examiner.
Assess candidate using the official 9-Band Criteria for: ${testType.toUpperCase()}.
Prompt Topic: "${promptTopic || "General IELTS Speaking / Writing Prompt"}".
Candidate Submission:
"""
${input}
"""
Audio Meta: WPM: ${audioMeta?.wpm || "N/A"}, Pauses: ${audioMeta?.pauseCount || "N/A"}.

Respond ONLY in valid JSON matching this schema:
{
  "band_overall": 6.5,
  "criteria": {
    "fluency_coherence": { "score": 6.5, "notes": "Diagnostic notes" },
    "lexical_resource": { "score": 7.0, "notes": "Diagnostic notes" },
    "grammatical_range_accuracy": { "score": 6.0, "notes": "Diagnostic notes" },
    "pronunciation": { "score": 6.5, "notes": "Diagnostic notes" }
  },
  "fillers_analysis": { "count": 3, "words": ["um"], "impact": "Notes" },
  "errors": [{ "original": "error", "correction": "fix", "rule": "rule" }],
  "band8_rewrite": "Band 8.5+ native rewrite",
  "speech_stats": { "estimated_wpm": 135, "pause_count": 4, "word_count": 120 }
}`;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: systemPrompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2
      }
    });
    const rawText = response.text?.trim() || "{}";
    let parsedResult;
    try {
      parsedResult = JSON.parse(rawText);
    } catch (e) {
      const match = rawText.match(/\{[\s\S]*\}/);
      parsedResult = match ? JSON.parse(match[0]) : null;
    }
    if (!parsedResult) {
      throw new Error("Failed to parse examiner response from model.");
    }
    session.history.unshift({
      id: `ielts_${Date.now()}`,
      type: "ielts",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      summary: promptTopic || `IELTS ${testType}`,
      bandOrRisk: `Band ${parsedResult.band_overall || 6.5}`
    });
    res.json({
      data: parsedResult,
      creditsRemaining: session.creditsRemaining
    });
  } catch (error) {
    console.error("IELTS evaluation error:", error);
    res.status(500).json({ error: error.message || "Evaluation failed." });
  }
});
app.post("/api/audit-sop", async (req, res) => {
  try {
    const {
      userId = "default_user",
      targetCountry = "germany",
      targetUniversity = "Technical University of Munich",
      degreeLevel = "masters",
      sopText,
      isDemo = false
    } = req.body;
    if (!sopText || typeof sopText !== "string" || sopText.trim().length === 0) {
      return res.status(400).json({ error: "Statement of Purpose text is required." });
    }
    const session = getOrCreateSession(userId);
    if (!isDemo) {
      if (session.creditsRemaining < 1) {
        return res.status(402).json({
          error: "Insufficient credits.",
          creditsRemaining: 0
        });
      }
      session.creditsRemaining -= 1;
    }
    if (!ai) {
      const mockAudit = {
        risk_score: 38,
        risk_level: "Medium",
        overall_summary: "The SOP demonstrates academic capability, but contains red flags regarding post-graduation intent and home ties.",
        visa_checklist: [
          {
            item: targetCountry === "germany" ? "APS & ECTS Continuity" : targetCountry === "uk" ? "Academic Progression (Appendix ST)" : targetCountry === "canada" ? "Section 216(1) Home Ties" : targetCountry === "usa" ? "INA 214(b) Non-Immigrant Intent" : targetCountry === "australia" ? "Genuine Student (GS) Direction 106" : targetCountry === "china" ? "JW201/202 & Health Authentication" : targetCountry === "italy" ? "Universitaly & CIMEA Comparability" : targetCountry === "france" ? "Campus France EEF Pedagogical Continuity" : "EMGS & eVAL Student Pass Approval",
            status: "warn",
            details: "Prior degree modules are not linked explicitly to curriculum."
          },
          { item: "Financial Logic & Sponsor Feasibility", status: "pass", details: "Funding mechanism clearly stated." },
          { item: "Specific Faculty Justification", status: "warn", details: "Relies on generic clich\xE9s." },
          { item: "Post-Study Repatriation Path", status: "fail", details: "Dual-intent hazard detected." }
        ],
        red_flags: [
          {
            category: "Dual-Intent / Visa Refusal Hazard",
            severity: "High",
            excerpt: "I aspire to build my long-term career and settle in the vibrant tech ecosystem abroad.",
            fix_recommendation: "Immediate refusal trigger. Reframe around returning to your home country."
          }
        ],
        strengths: [
          { title: "Quantitative Rigor", description: "Solid foundational coursework in algorithms." }
        ],
        humanized_rewrite_text: `To the Respected Admissions Committee and Visa Consular Section,

I am writing to formally submit my Statement of Purpose for the ${degreeLevel.toUpperCase()} program at ${targetUniversity}. Having completed my undergraduate degree with distinction, my academic objective is to acquire advanced competencies in computational systems. Upon concluding my studies, I intend to return immediately to my home country to spearhead modernization initiatives.`,
        officer_mock_questions: [
          { question: "Why this country over domestic programs?", recommended_talking_points: "Highlight unique lab equipment and domestic ROI." }
        ]
      };
      session.history.unshift({
        id: `sop_${Date.now()}`,
        type: "sop",
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        summary: `${targetCountry.toUpperCase()} - ${targetUniversity}`,
        bandOrRisk: `38% Risk (Medium)`
      });
      return res.json({
        data: mockAudit,
        creditsRemaining: session.creditsRemaining
      });
    }
    const countryGuidelines = {
      germany: `German Embassy & APS Compliance: ECTS module congruence, blocked account \u20AC11,904, home ties.`,
      uk: `UKVI Student Route (Appendix ST): Academic progression, departure intent, maintenance funds.`,
      canada: `IRCC Section 216(1)(b): Ties to home country, ROI justification, GIC $20,635 CAD, provincial attestation letter (PAL).`,
      usa: `US Consular INA Section 214(b): Non-immigrant intent, economic ties, liquid 1st-year sponsor assets, I-20 consistency.`,
      australia: `Australian Home Affairs Subclass 500: Genuine Student (GS) requirement under Ministerial Direction 106, financial capacity AUD $29,710/yr, OSHC cover, clear domestic career trajectory.`,
      china: `Chinese Embassy X1/X2 Visa Compliance: Form JW201/JW202 authorization, Foreigner Physical Examination, non-criminal record check, degree notarization, academic alignment with Chinese institutions.`,
      italy: `Italian Embassy & Consulate National Visa (Type D): Universitaly pre-enrollment validation, CIMEA Statement of Comparability / DoV, proof of minimum \u20AC6,079/yr liquid funds, suitable housing guarantee.`,
      france: `French Consular & Campus France VLS-TS Visa: "\xC9tudes en France" (EEF) procedure, academic progression continuity, minimum \u20AC615/month financial guarantee (\u20AC7,380/yr), 3-month accommodation proof.`,
      malaysia: `Malaysian Immigration Department (JIM) & EMGS: Electronic Visa Approval Letter (eVAL), MQA program accreditation, pre-arrival health screening, personal bond & financial solvency.`
    };
    const targetGuideline = countryGuidelines[targetCountry] || countryGuidelines.germany;
    const systemPrompt = `You are a Senior Consular Officer specializing in student visas for ${targetCountry.toUpperCase()}.
Audit candidate's SOP for: ${targetUniversity}, ${degreeLevel}, ${targetCountry.toUpperCase()}.
Official Criteria: ${targetGuideline}
SOP Text:
"""
${sopText}
"""
Respond ONLY with valid JSON matching this schema:
{
  "risk_score": 42,
  "risk_level": "Medium",
  "overall_summary": "Summary",
  "visa_checklist": [{ "item": "Title", "status": "pass", "details": "Notes" }],
  "red_flags": [{ "category": "Dual-Intent", "severity": "High", "excerpt": "text", "fix_recommendation": "fix" }],
  "strengths": [{ "title": "Title", "description": "desc" }],
  "humanized_rewrite_text": "Polished academic rewrite",
  "officer_mock_questions": [{ "question": "Q", "recommended_talking_points": "Points" }]
}`;
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: systemPrompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.25
      }
    });
    const rawText = response.text?.trim() || "{}";
    let parsedResult;
    try {
      parsedResult = JSON.parse(rawText);
    } catch (e) {
      const match = rawText.match(/\{[\s\S]*\}/);
      parsedResult = match ? JSON.parse(match[0]) : null;
    }
    if (!parsedResult) {
      throw new Error("Failed to parse SOP audit response from model.");
    }
    session.history.unshift({
      id: `sop_${Date.now()}`,
      type: "sop",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      summary: `${targetCountry.toUpperCase()} - ${targetUniversity}`,
      bandOrRisk: `${parsedResult.risk_score}% Risk (${parsedResult.risk_level})`
    });
    res.json({
      data: parsedResult,
      creditsRemaining: session.creditsRemaining
    });
  } catch (error) {
    console.error("SOP audit error:", error);
    res.status(500).json({ error: error.message || "Audit failed." });
  }
});
app.get("/api/system/schema", (_req, res) => {
  try {
    const schemaPath = path.resolve(process.cwd(), "supabase/schema.sql");
    if (fs.existsSync(schemaPath)) {
      const content = fs.readFileSync(schemaPath, "utf-8");
      return res.json({ schema: content });
    }
    res.json({ schema: "-- Schema file found in /supabase/schema.sql" });
  } catch (e) {
    res.status(500).json({ error: "Failed to read schema file" });
  }
});
var app_default = app;
export {
  app,
  app_default as default
};
