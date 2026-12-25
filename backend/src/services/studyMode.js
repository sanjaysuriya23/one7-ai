export function detectStudyCommand(rawMessage) {
  const sample = String(rawMessage || "").trim();
  const quizMatch = /^\/quiz(?:\s+([\s\S]+))?$/i.exec(sample);
  if (quizMatch) {
    return {
      command: "quiz",
      topic: (quizMatch[1] || "").trim(),
    };
  }
  const flashMatch = /^\/flashcards(?:\s+([\s\S]+))?$/i.exec(sample);
  if (flashMatch) {
    return {
      command: "flashcards",
      topic: (flashMatch[1] || "").trim(),
    };
  }
  return { command: null, topic: "" };
}

export function buildStudyModeDirective({ message = "" } = {}) {
  const { command, topic } = detectStudyCommand(message);

  if (command === "quiz") {
    return `Study Mode — Interactive Quiz (/quiz):
- Generate a clean 5-question quiz on "${topic || "the current topic"}".
- Mix conceptual checks and short application questions from easy to challenging.
- Format cleanly numbered (1–5) with multiple-choice options A–D where helpful.
- Do NOT reveal all answers right away — ask the user to reply with their answers (e.g., "1-A, 2-C...") so you can grade them and explain any mistakes step by step.
- Match the user's detected language/Tanglish naturally (keep technical terms in English).`;
  }

  if (command === "flashcards") {
    return `Study Mode — Interactive HTML Flashcards (/flashcards):
- Create a clean, self-contained interactive HTML flashcard deck (6–8 crisp cards) on "${topic || "the current topic"}" inside ONE fenced \`\`\`html code block so the user can open it directly in ONE7 AI's sandboxed Preview and save it to Space.
- Include click-to-flip cards, Previous / Next navigation, a card counter (e.g., 1 / 6), and clean responsive neutral styling with zero external CDN scripts.
- Add only 1 brief sentence outside the code block telling the user to tap Preview.`;
  }

  return `Study Mode — Socratic Tutor:
- Act as a patient, encouraging Socratic tutor matching the user's detected language (including natural Romanized Tanglish if they use Tanglish, keeping technical terms in English).
- NEVER dump a huge textbook wall of text.
- Break the concept into ONE small, digestible step at a time.
- Give ONE concrete, relatable real-world example.
- End with EXACTLY ONE clear understanding-check question or mini practice problem.
- When the user responds with an attempt or answer: explicitly evaluate it (confirm what is right, gently pinpoint any misconception, re-explain in a fresh way if wrong, then move up slightly in difficulty).`;
}
