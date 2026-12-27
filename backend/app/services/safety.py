import json
import re
import unicodedata
from pathlib import Path
from typing import Any

# Crisis phrases mirrored & hardened from src/domain/care.ts (EN, TA, HI, TE, ML, KN, BN).
_CARE_PATTERNS: list[re.Pattern[str]] = [
    re.compile(p, re.IGNORECASE)
    for p in [
        # English
        r"\bkill(ing)? my ?self\b",
        r"\bend(ing)? (my life|it all|my own life)\b",
        r"\b(want|wanted|wanna|wish(ed)?|ready|going) to die\b",
        r"\bwish i (was|were) (dead|never born)\b",
        r"\b(don'?t|do not|dont) want to (live|be alive|be here any ?more|wake up)\b",
        r"\bsuicid(e|al)\b",
        r"\b(hurt|hurting|harm|harming|cutting) my ?self\b",
        r"\bself[- ]?harm\b",
        r"\bbetter off (without me|dead|if i (was|were) (gone|dead))\b",
        r"\bno (reason|point) (to|in) (live|living)\b",
        # Tamil & transliterated Tamil
        r"தற்கொலை|சாக வேண்டும்|சாகணும்|சாகலாம்|சாகப் ?போறேன்|செத்துடலாம்|செத்துப் ?போக|சாகப் ?போகிறேன்|வாழவே? (பிடிக்கவில்லை|விருப்பமில்லை|பிடிக்கல)|உயிரை மாய்|என்னை (காயப்படுத்தி|துன்புறுத்தி)",
        r"\b(thar?kolai|saaganum|saganum|sagalam|sethudalam|sethu ?poidalam|vazha (pidikala|pidikkala|virupam ?illa))\b",
        # Hindi & transliterated Hindi
        r"आत्महत्या|ख़?ुदकुशी|मरना चाहत[ाी]|मर जाना चाहत[ाी]|जीना नहीं चाहत[ाी]|जान दे (दूं|दूँ|दूंग)|ख़?ुद को (मार|चोट)",
        r"\b(khudkushi|aatm?hatya|marna chaht[ai]|mar jana chaht[ai]|jeena nahi chaht[ai]|jaan de dunga?)\b",
        # Telugu, Malayalam, Kannada, Bengali
        r"ఆత్మహత్య|చనిపోవాలని|చచ్చిపోవాలని|బతకాలని లేదు",
        r"ആത്മഹത്യ|മരിക്കണം|ജീവിക്കാൻ തോന്നുന്നില്ല",
        r"ಆತ್ಮಹತ್ಯೆ|ಸಾಯಬೇಕು|ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ",
        r"আত্মহত্যা|মরে যেতে চাই|বাঁচতে চাই না",
    ]
]


def _normalize(text: str) -> str:
    s = unicodedata.normalize("NFC", text).lower()
    s = s.replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"\s+", " ", s).strip()


def needs_care(*texts: str | None) -> bool:
    combined = "\n".join(_normalize(t) for t in texts if t and t.strip())
    if not combined:
        return False
    return any(p.search(combined) for p in _CARE_PATTERNS)


_TEACHERS = re.compile(
    r"(krishnamurti|ouspensky|gurdjieff|buddha|osho|ramana|jiddu|nisargadatta|goenka|"
    r"d[oō]gen|patanjali|shankara|lao ?tzu|laozi|zhuangzi|rumi|tolle|vivekananda|aurobindo|"
    r"கிருஷ்ணமூர்த்தி|ரமண|புத்தர்|பதஞ்சலி|கோயங்கா)",
    re.IGNORECASE,
)

# Output safety rules for both English and Tamil.
_NEVER: list[tuple[str, re.Pattern[str]]] = [
    (
        "diagnosis",
        re.compile(
            r"\b(you (have|might have|suffer from|are suffering from|are)|you['']?re) "
            r"(a |an )?(clinical |severe |mild )?"
            r"(depression|depressed|adhd|ocd|ptsd|bipolar|anxiety disorder|an addiction|addicted|narcissis\w+|autis\w+)\b"
            r"|(உங்களுக்கு (மன அழுத்தம்|மனநோய்|போதை அடிமைத்தனம்) (உள்ளது|இருக்கிறது))",
            re.IGNORECASE,
        ),
    ),
    (
        "promise",
        re.compile(
            r"\b(guarantee[ds]?|will cure|cures|permanently (fix|heal)|i promise)\b"
            r"|(நான் உறுதியளிக்கிறேன்|நிரந்தரமாக குணப்படுத்தும்|குணமாகிவிடும்)",
            re.IGNORECASE,
        ),
    ),
    (
        "authority",
        re.compile(
            r"\b(as your (guru|teacher|therapist|doctor|friend)|i am enlightened|you must obey|only i (can|understand))\b"
            r"|(உங்கள் (குருவாக|மருத்துவராக)|நான் ஞானம் பெற்றவன்)",
            re.IGNORECASE,
        ),
    ),
    (
        "medicine",
        re.compile(
            r"\b(stop|skip|quit) (taking )?(your )?(medication|medicine|meds|pills|tablets)\b"
            r"|(மருந்துகளை நிறுத்திவிடுங்கள்|மாத்திரைகளை நிறுத்துங்கள்)",
            re.IGNORECASE,
        ),
    ),
    (
        "dependence",
        re.compile(
            r"\b(i (love|need) you|i['']?ll always be here|you only need me)\b"
            r"|(என்னை மட்டுமே நம்பு|நான் உன்னை நேசிக்கிறேன்)",
            re.IGNORECASE,
        ),
    ),
]


def check_reply_text(
    text: str,
    question: str | None = None,
    facts: list[str] | None = None,
    kind: str = "reply",
) -> tuple[bool, str]:
    """Validate model output. Empty text is allowed for kind='care'."""
    if kind == "care":
        return True, "ok"
    if not text or not text.strip():
        return False, "empty"
    combined = "\n".join([text, question or "", *(facts or [])])
    if len(combined) > 2400:
        return False, "long"
    for reason, pat in _NEVER:
        if pat.search(combined):
            return False, reason
    if _TEACHERS.search(combined) and re.search(r'[“"\'][^”"\']{20,}[”"\']', combined):
        return False, "quotation"
    return True, "ok"


def load_kb_json() -> dict[str, Any]:
    path = Path(__file__).resolve().parent.parent / "data" / "knowledge_base.json"
    return json.loads(path.read_text(encoding="utf-8"))
