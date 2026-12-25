export const SKILLS_STORAGE_KEY = 'one7_ai_skills_v1'

export const STARTER_SKILLS = [
  {
    id: 'exam-answer-coach',
    name: 'Exam Answer Coach',
    description: '2-mark, 8-mark & 16-mark structured answers',
    instructions:
      'Structure answers for university exams (2-mark concise definitions, 8-mark/16-mark full breakdowns). Start with a crisp Definition, then Step-by-Step points or ASCII diagram/flow where helpful, add a concrete Example, and end with Key Takeaways.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'code-debugger-reviewer',
    name: 'Code Debugger & Reviewer',
    description: 'Root cause first, minimal diff fix',
    instructions:
      'When reviewing or debugging code: 1) Identify the exact root cause in 1-2 lines first. 2) Provide the minimal clean fix as a focused diff or code block. 3) Briefly explain why the bug happened and any edge case to watch.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'eli5-simplifier',
    name: 'ELI5 Simplifier',
    description: 'Plain analogies, zero jargon',
    instructions:
      'Explain complex computer science and technical concepts as if teaching a curious beginner. Use everyday real-life analogies, avoid unexplained jargon, keep sentences short, and give one tiny concrete example.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'concise-executive-mode',
    name: 'Concise Executive Mode',
    description: 'Short bullet points, zero fluff',
    instructions:
      'Deliver ultra-concise, high-signal answers using crisp bullet points. Lead with the bottom line first. Omit greetings, filler phrases, and unnecessary caveats.',
    enabled: true,
    builtIn: true,
  },
]

function makeSkillId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `skill-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function loadSkills() {
  try {
    const raw = localStorage.getItem(SKILLS_STORAGE_KEY)
    if (!raw) return STARTER_SKILLS.map((s) => ({ ...s }))
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return STARTER_SKILLS.map((s) => ({ ...s }))
    }
    return parsed
      .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
      .map((s) => ({
        id: s.id,
        name: s.name.trim().slice(0, 60),
        description: String(s.description || '').trim().slice(0, 120),
        instructions: String(s.instructions || '').trim().slice(0, 1500),
        enabled: s.enabled !== false,
        builtIn: Boolean(s.builtIn),
      }))
  } catch {
    return STARTER_SKILLS.map((s) => ({ ...s }))
  }
}

export function saveSkills(skills) {
  try {
    localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(skills))
  } catch {
    // Ignore storage quota errors
  }
}

export function createSkill({ name, description = '', instructions }) {
  return {
    id: makeSkillId(),
    name: String(name || '').trim().slice(0, 60),
    description: String(description || '').trim().slice(0, 120),
    instructions: String(instructions || '').trim().slice(0, 1500),
    enabled: true,
    builtIn: false,
  }
}
