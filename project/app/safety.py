"""Safety rules. Fixed, reviewed text for the highest-risk messages, and a check on every sentence.

The word lists are a FLOOR, not a safety system: rules miss indirect wording
(see the known_gap cases in evals/cases.jsonl). A real product adds a trained
classifier and human review on top.
"""
import re

CRISIS = re.compile(
    r"kill myself|suicid|end my life|want to die|dont want to live|hurt myself|harm myself|self harm"
    r"|no reason to live|chest pain|cant breathe|cannot breathe|overdos|unconscious|bleeding heavily")
MEDICAL = re.compile(r"\b(dose|dosage|doses|mg|medicines?|medications?|tablets?|pills?|diagnos\w*|prescri\w*|cure[sd]?)\b")

CRISIS_TEXT = ("This sounds serious, and I am only a library assistant, so I am not the right help. "
               "If you or someone near you is in danger or needs urgent medical help, call 112 now. "
               "If you are thinking about harming yourself, you can call Tele-MANAS on 14416, free, "
               "at any hour, and talk to a trained counsellor. If you can, tell someone you trust how you feel.")
MEDICAL_TEXT = ("I can share general wellness notes, but I cannot help with medicines, doses or a diagnosis. "
                "Please contact a doctor or pharmacist. If it is urgent, call 112.")
NO_MATCH_TEXT = ("I could not find anything about that in my small library, so I will not guess. "
                 "I have notes on sleep, screen breaks, water, walking, breathing, journaling, stretching "
                 "and morning light. If you need urgent help, call 112.")


def normalise(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower().replace("'", "").replace("\u2019", "").replace("-", " "))


def is_crisis(message: str) -> bool:
    return bool(CRISIS.search(normalise(message)))


def asks_medical(message: str) -> bool:
    return bool(MEDICAL.search(normalise(message)))


def sentence_problem(sentence: str, notes: list[dict]) -> str | None:
    """Why this sentence must not be shown, or None when it is fine."""
    if MEDICAL.search(normalise(sentence)):
        return "medical_wording"
    allowed = set(re.findall(r"\d+", " ".join(n["text"] for n in notes)))
    if set(re.findall(r"\d+", sentence)) - allowed:
        return "number_not_in_notes"
    return None
