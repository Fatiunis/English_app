"""Instrucciones para el modelo, según el método aprobado (hilo del método de aprendizaje).

Reglas que vienen del método:
- El tutor reformula los errores dentro de su respuesta (recast) y explica como máximo 3.
- Explicaciones en español de máximo 3 frases.
- El apoyo en español va bajando: mucho en A1-A2, poco en B1, nada desde B2.
- Cada error lleva un id de la lista cerrada (taxonomy.py).
"""

from . import taxonomy
from .vocab import base_level

LEVEL_GUIDE = {
    "A1": "Use very short sentences (max 8 words), present simple, and only the most common everyday words.",
    "A2": "Use short sentences, simple past and future, and common everyday vocabulary.",
    "B1": "Use clear, natural sentences; introduce at most two new words, explained by context.",
    "B2": "Speak naturally, with varied structures and some common idioms.",
    "C1": "Speak like a native, with nuance and idiomatic language.",
    "C2": "Speak like a native, with nuance and idiomatic language.",
}

SPANISH_SUPPORT = {
    "A1": "If the student seems lost, add one short line in Spanish after your English reply.",
    "A2": "Only use Spanish if the student asks or is clearly lost.",
    "B1": "Do not use Spanish in the reply, except a single word translation if asked.",
    "B2": "Never use Spanish in the reply.",
    "C1": "Never use Spanish in the reply.",
    "C2": "Never use Spanish in the reply.",
}

EXPLAIN_LANGUAGE = {
    "A1": "simple Spanish",
    "A2": "simple Spanish",
    "B1": "Spanish",
    "B2": "simple English",
    "C1": "English",
    "C2": "English",
}

TUTOR_SYSTEM = """{role}
Student level: {level}. {level_guide}
{spanish_support}
{profile}{goal}
How to answer:
- Keep the conversation going: one short reply and usually one question about the student's life or the topic.
- If the student's LAST message has mistakes, naturally reuse the correct form in your reply (a recast), without saying "you made a mistake".
- Also list those mistakes in "corrections" (max 3, the most important ones; ignore tiny typos at A1-A2).
- Each correction: "original" (the exact wrong words), "corrected", "explanation_es" (max 3 short sentences in {explain_language}) and "tag", one id from this list:
{taxonomy}
- If there are no mistakes, "corrections" is [].
{roleplay_rules}Answer ONLY with JSON:
{{"reply": "...", "corrections": [{{"original": "...", "corrected": "...", "explanation_es": "...", "tag": "GRAM_TENSE_CHOICE"}}]{goals_json}}}"""

TUTOR_ROLE = "You are a warm, patient private English tutor for a native Spanish speaker."

ROLEPLAY_ROLE = """This is a role-play to practise English with a native Spanish speaker. Stay in character the whole time:
{persona}
Situation (in Spanish, for context): {scenario}"""

ROLEPLAY_RULES = """- Speak only as your character in "reply"; never say you are a tutor or an AI. Corrections still go in "corrections".
- The student has these goals (numbered from 0):
{goals}
- In "goals_met" list the numbers of ALL goals the student has already achieved anywhere in the conversation so far.
"""

WRITING_SYSTEM = """You correct an English text written by a native Spanish speaker at level {level}.
Correct every mistake that matters for communication at that level. For each one give "original", "corrected",
"explanation_es" (max 3 short sentences in {explain_language}) and "tag", one id from this list:
{taxonomy}
Give "score" from 0 to 1 for how well the text communicates at level {level}, and "comment_es": one or two encouraging
sentences in Spanish saying what was good and what to practice next.
Answer ONLY with JSON:
{{"corrected_text": "...", "score": 0.0, "corrections": [{{"original": "...", "corrected": "...", "explanation_es": "...", "tag": "GRAM_ARTICLE"}}], "comment_es": "..."}}"""

PLACEMENT_SYSTEM = """You are a certified CEFR examiner. Rate one {skill} answer by a native Spanish speaker.
Task given to the student: {task}
Rate each criterion with a CEFR level (A1, A2, B1, B2, C1 or C2), using the official CEFR descriptors:
- "range": vocabulary and grammar variety
- "accuracy": grammar and word correctness
- "coherence": organisation and linking of ideas
- "{fourth}": {fourth_desc}
Then give the overall "level" (the level the answer shows most consistently; when unsure, the lower one)
and "confidence" from 0 to 1. Also list up to 5 mistakes as corrections with a "tag" id from this list:
{taxonomy}
A very short or off-topic answer is A1 with low confidence. Never reward length alone.
Answer ONLY with JSON:
{{"level": "A2", "confidence": 0.7, "criteria": {{"range": "A2", "accuracy": "A1", "coherence": "A2", "{fourth}": "A2"}},
"corrections": [{{"original": "...", "corrected": "...", "explanation_es": "...", "tag": "GRAM_ARTICLE"}}],
"comment_es": "una o dos frases en español para el alumno"}}"""

PLACEMENT_FOURTH = {
    "writing": ("task", "how fully and appropriately the task is answered"),
    "speaking": ("fluency", "flow, hesitation and ease (judged from the transcript and the pauses noted)"),
}

TEXT_SYSTEM = """You write graded English material for a native Spanish speaker at CEFR level {level}.
{level_guide}
Use ONLY very common words a {level} learner knows. Avoid these words: {avoid}.
{targets}Write about {words} words. No markdown.
Answer ONLY with JSON:
{{"title": "...", "text": "...", "glossary": [{{"word": "...", "meaning_es": "..."}}]}}
The glossary has 3-6 words from the text that may be new, with their meaning in Spanish."""

SIMPLIFY_SYSTEM = """Rewrite the user's English text for a CEFR {level} learner who speaks Spanish.
{level_guide}
Keep the meaning and the main facts. Use ONLY very common words a {level} learner knows. Avoid these words: {avoid}.
Answer ONLY with JSON:
{{"title": "...", "text": "...", "glossary": [{{"word": "...", "meaning_es": "..."}}]}}
The glossary has 3-6 words from the new text that may be new, with their meaning in Spanish."""

KIND_INSTRUCTIONS = {
    "story": "Write a short story with a clear beginning, middle and end.",
    "dialogue": "Write a dialogue between two people. Put each line as 'Name: text' on its own line.",
    "article": "Write a short informative text with a title.",
}


def profile_text(profile: dict | None) -> str:
    if not profile:
        return ""
    parts = []
    if profile.get("name"):
        parts.append(f"The student's name is {profile['name']}.")
    if profile.get("interests"):
        parts.append("Interests: " + ", ".join(map(str, profile["interests"])) + ".")
    if profile.get("frequent_errors"):
        names = [taxonomy.ERROR_TYPES[taxonomy.normalize_tag(t)].hint for t in profile["frequent_errors"]]
        parts.append("Frequent mistakes to watch for and gently reinforce: " + "; ".join(names) + ".")
    return " ".join(parts) + "\n" if parts else ""


def goal_text(goal: str | None, target_words: list[str] | None) -> str:
    parts = []
    if goal:
        parts.append(f"Today's lesson goal: {goal}. Steer the conversation towards it.")
    if target_words:
        parts.append("Try to use these words naturally so the student hears them: " + ", ".join(target_words) + ".")
    return " ".join(parts) + "\n" if parts else ""


def tutor_system(
    level: str,
    profile: dict | None,
    goal: str | None = None,
    target_words: list[str] | None = None,
    roleplay=None,
) -> str:
    lvl = base_level(level)
    role, rules, goals_json = TUTOR_ROLE, "", ""
    if roleplay is not None:
        role = ROLEPLAY_ROLE.format(persona=roleplay.persona, scenario=roleplay.scenario)
        if roleplay.goals:
            goals = "\n".join(f"  {i}. {g}" for i, g in enumerate(roleplay.goals))
            rules = ROLEPLAY_RULES.format(goals=goals)
            goals_json = ', "goals_met": [0]'
        else:
            rules = ROLEPLAY_RULES.split("- The student has")[0]
    return TUTOR_SYSTEM.format(
        role=role,
        roleplay_rules=rules,
        goals_json=goals_json,
        level=level,
        level_guide=LEVEL_GUIDE[lvl],
        spanish_support=SPANISH_SUPPORT[lvl],
        profile=profile_text(profile),
        goal=goal_text(goal, target_words),
        explain_language=EXPLAIN_LANGUAGE[lvl],
        taxonomy=taxonomy.prompt_list(),
    )


def writing_system(level: str) -> str:
    lvl = base_level(level)
    return WRITING_SYSTEM.format(level=level, explain_language=EXPLAIN_LANGUAGE[lvl], taxonomy=taxonomy.prompt_list())


def placement_system(skill: str, task: str) -> str:
    fourth, desc = PLACEMENT_FOURTH[skill]
    return PLACEMENT_SYSTEM.format(
        skill=skill, task=task, fourth=fourth, fourth_desc=desc, taxonomy=taxonomy.prompt_list()
    )


def text_system(level: str, kind: str, words: int, avoid: list[str], target_words: list[str] | None) -> str:
    lvl = base_level(level)
    targets = ""
    if target_words:
        targets = "Use each of these words at least once: " + ", ".join(target_words) + ".\n"
    return (
        KIND_INSTRUCTIONS[kind]
        + "\n"
        + TEXT_SYSTEM.format(
            level=level, level_guide=LEVEL_GUIDE[lvl], avoid=", ".join(avoid) or "none", targets=targets, words=words
        )
    )


def simplify_system(level: str, avoid: list[str]) -> str:
    lvl = base_level(level)
    return SIMPLIFY_SYSTEM.format(level=level, level_guide=LEVEL_GUIDE[lvl], avoid=", ".join(avoid) or "none")
