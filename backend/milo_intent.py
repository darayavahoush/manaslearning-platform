"""
Lightweight intent helpers for Milo (no network calls):
  * which language the reply should be in (script / romanised Hindi / Tamil / Telugu / language pill)
  * "what is X?" definition questions (answer first, then suggest the matching simulator)
  * parent concern messages such as "my child is not speaking" (answer, ask for details, suggest a specialist)
"""

import json
import os
import re
from typing import Optional

_DEF_PATH = os.path.join(os.path.dirname(__file__), "milo_definitions.json")
with open(_DEF_PATH, encoding="utf-8") as _f:
    DEFINITIONS = json.load(_f)
_DEF_RE = {k: re.compile(v["pattern"], re.IGNORECASE) for k, v in DEFINITIONS.items()}

LANG_NAMES = {
    "hi-IN": "Hindi (Devanagari script)",
    "ta-IN": "Tamil (Tamil script)",
    "te-IN": "Telugu (Telugu script)",
}

# --- language detection ----------------------------------------------------
_SCRIPT_LANG = [
    (re.compile(r"[ऀ-ॿ]"), "Hindi (Devanagari script)"),
    (re.compile(r"[஀-௿]"), "Tamil (Tamil script)"),
    (re.compile(r"[ఀ-౿]"), "Telugu (Telugu script)"),
    (re.compile(r"[ಀ-೿]"), "Kannada (Kannada script)"),
    (re.compile(r"[ഀ-ൿ]"), "Malayalam (Malayalam script)"),
]
_ROMAN_HINDI = re.compile(
    r"\b(kya|kaise|kyun|kyon|nahi|nahin|hai|hain|hota|hoti|mera|meri|mere|baccha|bacha|bachha|bachhe|beta|beti|"
    r"bolta|bolti|bolna|karoon|karun|karu|karein|kare|batao|bataiye|kripya|madad|theek|samajh|padhai|padhta|padhti|"
    r"likhta|likhti|ghar|chahiye|sakta|sakti|karna|dikkat|samasya)\b",
    re.IGNORECASE,
)
_ROMAN_TAMIL = re.compile(
    r"\b(enna|eppadi|solla|theriyuma|pesala|pesa|pesamatran|pesamatrar|mudiyala|solunga|en kuzhandhai|kuzhandhai|paiyan|ponnu)\b",
    re.IGNORECASE,
)
_ROMAN_TELUGU = re.compile(
    r"\b(cheppandi|ela|emiti|matladadu|matladatledu|matladadam|pillavadu)\b",
    re.IGNORECASE,
)


def detect_reply_language(message: str, lang_pref: Optional[str] = None) -> Optional[str]:
    """Return a language name for the reply, or None for English."""
    for rx, name in _SCRIPT_LANG:
        if rx.search(message):
            return name
    if lang_pref in LANG_NAMES:
        return LANG_NAMES[lang_pref]
    if len(_ROMAN_HINDI.findall(message)) >= 1:
        return LANG_NAMES["hi-IN"]
    if _ROMAN_TAMIL.search(message):
        return LANG_NAMES["ta-IN"]
    if _ROMAN_TELUGU.search(message):
        return LANG_NAMES["te-IN"]
    return None


# --- definition questions --------------------------------------------------
_DEF_LEAD = re.compile(
    r"\b(what\s+is|what's|whats|what\s+are|define|explain|meaning\s+of|tell\s+me\s+about)\b", re.IGNORECASE
)
_DEF_TAIL = re.compile(
    r"(kya\s+hai|kya\s+hota\s+hai|kya\s+hota|kya\s+hain|क्या\s+है|क्या\s+होता\s+है|என்றால்\s+என்ன|అంటే\s+ఏమిటి|అంటే\s+ఏంటి|"
    r"enna\s+(?:endru|nu)|ante\s+(?:emiti|enti))",
    re.IGNORECASE,
)


def find_definition(message: str) -> Optional[str]:
    """Key of the definition to answer, if the message is a 'what is X?' style question about a known term."""
    m = message.strip()
    for key, rx in _DEF_RE.items():
        if not rx.search(m):
            continue
        short = len(re.findall(r"\w+", m)) <= 3
        if short or _DEF_LEAD.search(m) or _DEF_TAIL.search(m):
            return key
    return None


# --- parent concern messages -------------------------------------------------
_CONCERN = re.compile(
    r"(not\s+speak|isn'?t\s+speak|doesn'?t\s+speak|does\s+not\s+speak|not\s+talk|isn'?t\s+talk|doesn'?t\s+talk|does\s+not\s+talk|"
    r"non[- ]?verbal|no\s+words|few\s+words|not\s+saying|can'?t\s+speak|cannot\s+speak|late\s+talk|not\s+respond|"
    r"bolta\s+nahi|bolti\s+nahi|nahi\s+bolta|nahi\s+bolti|bol\s+nahi|baat\s+nahi|baat\s+nahin|bolna\s+nahi|bolta\s+nahin|"
    r"बोलता\s+नहीं|बोलती\s+नहीं|नहीं\s+बोलता|नहीं\s+बोलती|बोल\s+नहीं|बात\s+नहीं|"
    r"பேசவில்லை|பேசமாட்ட|பேச\s+மாட்ட|பேசுவதில்லை|"
    r"మాట్లాడడం\s+లేదు|మాట్లాడట్లేదు|మాట్లాడదు|మాట్లాడడు|"
    r"pesala|pesamatr|matladadu|matladatledu)",
    re.IGNORECASE,
)


def is_concern(message: str) -> bool:
    return bool(_CONCERN.search(message))


# --- suggested next steps (frontend renders these as buttons) --------------------
def actions_for(definition_key: Optional[str], concern: bool, declined: bool = False) -> list:
    acts = []
    if definition_key:
        acts.append("experience:" + DEFINITIONS[definition_key]["experience"])
        acts.append("consult")
    elif concern:
        acts.append("consult")
        acts.append("assessment")
    elif declined:
        acts.append("consult")
    return acts
