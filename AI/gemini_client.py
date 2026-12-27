import json
import re
import time
from typing import Any
from google import genai
from google.genai import types
from config import GEMINI_API_KEY, GEMINI_MODEL

_client: genai.Client | None = None
_commentary_cooldown_until = 0.0

_BLOCKED_PATTERNS = re.compile(
    r"\b("
    r"f+u+c+k+\w*|f+u+c+h+\w*|f+u+k+\w*|f\*+k\w*|"
    r"s+h+i+t+\w*|b+i+t+c+h+\w*|b+a+s+t+a+r+d+\w*|"
    r"a+s+s+h+o+l+e+\w*|d+i+c+k+\w*|c+o+c+k+\w*|p+u+s+s+y+\w*|c+u+n+t+\w*|"
    r"w+h+o+r+e+\w*|s+l+u+t+\w*|n+i+g+g+\w*|f+a+g+g*\w*|r+e+t+a+r+d+\w*|"
    r"i+d+i+o+t+\w*|s+t+u+p+i+d+|l+o+s+e+r+|"
    r"kill\s+(your\s*self|yourself|you|u|him|her|them)|kys|"
    r"m+a+d+[ae]+r+c+h+o+d+\w*|b+h+[ae]+n+c+h+o+d+\w*|b+e+h+e+n+c+h+o+d+\w*|"
    r"c+h+u+t+i+y+a+\w*|g+a+a*n+d+u+\w*|h+a+r+a+m+i+\w*|k+a+m+i+n+[ae]+\w*|r+a+n+d+i+\w*"
    r")\b",
    re.IGNORECASE,
)


def _get_client() -> genai.Client | None:
    global _client
    if not GEMINI_API_KEY or GEMINI_API_KEY == "your-gemini-api-key-here":
        return None
    if _client is None:
        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


def is_gemini_configured() -> bool:
    return bool(GEMINI_API_KEY and GEMINI_API_KEY != "your-gemini-api-key-here")


def _format_ball_over(ball: dict[str, Any]) -> str:
    """Format over.ball using legal balls completed before an illegal delivery (e.g. wide)."""
    ball_in_over = int(ball["ballInOver"])
    display_ball = ball_in_over if ball.get("isLegal", True) else max(0, ball_in_over - 1)
    return f"{ball['over']}.{display_ball}"


def fallback_commentary(match: dict[str, Any], ball: dict[str, Any]) -> str:
    """Data-only one-liner used when Gemini is unconfigured or unreachable."""
    over_label = _format_ball_over(ball)
    event = str(ball.get("event") or "").upper()
    runs = int(ball["runs"])
    team = match["homeTeam"] if int(ball["innings"]) % 2 == 1 else match["awayTeam"]

    if ball["wicket"] or event == "WICKET":
        return f"Wicket at {over_label}! {team} lose a crucial wicket with no run added."
    if event == "WIDE":
        return f"Wide ball at {over_label} — {team} pick up {ball['extras']} extra run."
    if runs == 6:
        return f"Six at {over_label}! Clean strike adds 6 runs for {team}."
    if runs == 4:
        return f"Four at {over_label}! Crisp boundary adds 4 runs to {team}'s total."
    if runs == 0:
        return f"Dot ball at {over_label} — tight delivery keeps {team} quiet."
    return f"{runs} run{'s' if runs != 1 else ''} taken at {over_label} for {team}."


_GEMINI_COMMENTARY_EVENTS = {"TWO", "THREE", "FOUR", "SIX", "WICKET", "WIDE"}


def generate_commentary(match: dict[str, Any], ball: dict[str, Any]) -> tuple[str, str]:
    """Generate one crisp line of commentary strictly from the ball data."""
    global _commentary_cooldown_until
    event = str(ball.get("event") or "").upper()
    if (
        (event and event not in _GEMINI_COMMENTARY_EVENTS and not ball.get("wicket"))
        or time.monotonic() < _commentary_cooldown_until
    ):
        return fallback_commentary(match, ball), "fallback"

    client = _get_client()
    if client is None:
        return fallback_commentary(match, ball), "fallback"

    batting_team = match["homeTeam"] if int(ball["innings"]) % 2 == 1 else match["awayTeam"]
    display_over = _format_ball_over(ball)
    ball_context = {
        "homeTeam": match["homeTeam"],
        "awayTeam": match["awayTeam"],
        "battingTeam": batting_team,
        "format": match["format"],
        "innings": ball["innings"],
        "over": ball["over"],
        "ballLabel": display_over,
        "event": ball.get("event"),
        "runs": ball["runs"],
        "extras": ball["extras"],
        "wicket": ball["wicket"],
        "isLegal": ball["isLegal"],
    }

    prompt = (
        "Write exactly ONE short, energetic cricket commentary line (under 20 words) "
        "for this delivery.\n"
        "STRICT RULES:\n"
        "- Use ONLY the facts in the JSON below.\n"
        "- Do NOT invent player names, shot types, fielders, speeds, or pitch details.\n"
        "- Return plain text only (no quotes, no bullet points, no markdown).\n\n"
        f"Delivery JSON:\n{json.dumps(ball_context)}"
    )

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.6,
                max_output_tokens=60,
            ),
        )
        text = (response.text or "").strip().replace("\n", " ")
        if not text:
            return fallback_commentary(match, ball), "fallback"
        return text, "gemini"
    except Exception as exc:
        if "429" in str(exc) or "RESOURCE_EXHAUSTED" in str(exc):
            _commentary_cooldown_until = time.monotonic() + 20.0
        print(f"[AI] Gemini commentary failed: {exc}")
        return fallback_commentary(match, ball), "fallback"


def fallback_answer(facts: dict[str, Any], question: str) -> str:
    """Deterministic fallback answer derived strictly from computed DB facts."""
    q = question.lower()
    state = facts["currentState"]
    inn = state.get("statsThisInnings") or {
        "fours": 0,
        "sixes": 0,
        "extras": 0,
        "wides": 0,
    }

    if any(word in q for word in ("top scorer", "leading scorer", "highest scorer", "bowler", "wicket taker", "player", "century", "fifty")):
        return (
            "I cannot answer player-specific questions because individual batter and "
            "bowler names are not stored in the match data."
        )
    if "score" in q:
        return (
            f"{state['battingTeam']} are {state['runs']}/{state['wickets']} "
            f"in {state['overs']} overs (Innings {state['innings']})."
        )
    if "run rate" in q or "crr" in q:
        return f"The current run rate is {state['runRate']}."
    if "over" in q:
        return f"{state['battingTeam']} have completed {state['overs']} overs in innings {state['innings']}."
    if "four" in q or "six" in q or "boundar" in q:
        return (
            f"In innings {state['innings']}, there have been {inn['fours']} fours "
            f"and {inn['sixes']} sixes."
        )
    if "wide" in q or "extra" in q:
        return (
            f"In innings {state['innings']}, there have been {inn['extras']} extras "
            f"({inn['wides']} wides)."
        )
    if "wicket" in q:
        return f"{state['wickets']} wickets have fallen in innings {state['innings']}."
    return "This question cannot be answered from the available stored match data."


def answer_question(facts: dict[str, Any], question: str) -> tuple[str, str]:
    """Answer a fan question strictly from stored match facts via Gemini."""
    client = _get_client()
    if client is None:
        return fallback_answer(facts, question), "fallback"

    system_instruction = (
        "You are Krikbuzz Live's factual cricket match assistant. "
        "Answer the user's question strictly using ONLY the provided MATCH_FACTS JSON. "
        "NEVER invent, estimate, or assume any number, player name, venue detail, or event "
        "that is not explicitly present in MATCH_FACTS. "
        "If playerDataAvailable is false and the user asks about a batter, bowler, top scorer, "
        "or wicket-taker, politely refuse and explain that player-level data is not stored yet. "
        "If the question cannot be answered from MATCH_FACTS, clearly say you cannot answer it "
        "from the available stored match data. Keep answers concise (1-2 sentences)."
    )

    prompt = (
        f"MATCH_FACTS:\n{json.dumps(facts, indent=2)}\n\n"
        f"QUESTION:\n{question.strip()}"
    )

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.1,
                max_output_tokens=160,
            ),
        )
        text = (response.text or "").strip()
        if not text:
            return fallback_answer(facts, question), "fallback"
        return text, "gemini"
    except Exception as exc:
        print(f"[AI] Gemini ask failed: {exc}")
        return fallback_answer(facts, question), "fallback"


def fallback_moderate(text: str) -> tuple[bool, str]:
    """Lightweight profanity/harassment check when Gemini is unavailable."""
    if _BLOCKED_PATTERNS.search(text):
        return False, "Message blocked by moderation: abusive or disrespectful language detected."
    return True, ""


def moderate_message(text: str) -> tuple[bool, str, str]:
    """Return (allowed, reason, source). Allows normal cricket banter."""
    cleaned = text.strip()
    if not cleaned:
        return False, "Message cannot be empty.", "fallback"

    # Fast local safety catch for obvious abuse before calling Gemini.
    local_allowed, local_reason = fallback_moderate(cleaned)
    if not local_allowed:
        return False, local_reason, "fallback"

    client = _get_client()
    if client is None:
        return True, "", "fallback"

    system_instruction = (
        "You are a content moderator for a live cricket fan chat. "
        "Block ONLY genuinely abusive content: profanity, slurs, hate speech, harassment, "
        "personal insults, threats of violence, or sexually explicit content. "
        "ALLOW normal sports passion and cricket banter such as 'what a terrible shot', "
        "'bowler got smashed', 'out! oh no', 'come on India', or friendly teasing of teams. "
        'Reply ONLY with strict JSON: {"allowed": true, "reason": ""} or '
        '{"allowed": false, "reason": "short polite explanation"}.'
    )

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=f"CHAT_MESSAGE:\n{cleaned}",
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.0,
                max_output_tokens=80,
                response_mime_type="application/json",
            ),
        )
        raw = (response.text or "").strip()
        parsed = json.loads(raw)
        allowed = bool(parsed.get("allowed", True))
        reason = str(parsed.get("reason") or "").strip()
        if not allowed and not reason:
            reason = "Message blocked by moderation. Please keep chat respectful."
        return allowed, reason, "gemini"
    except Exception as exc:
        print(f"[AI] Gemini moderation failed: {exc}")
        return True, "", "fallback"


def fallback_innings_summary(facts: dict[str, Any]) -> tuple[str, list[str]]:
    """Deterministic innings summary + 3 highlights from exact stored stats."""
    team = facts["battingTeam"]
    bowling = facts["bowlingTeam"]
    runs = facts["runs"]
    wickets = facts["wickets"]
    overs = facts["overs"]
    rr = facts["runRate"]
    top_over = facts.get("topOver")

    summary = (
        f"{team} finished Innings {facts['innings']} on {runs}/{wickets} "
        f"in {overs} overs against {bowling} (run rate {rr})."
    )
    h1 = f"Final total: {runs}/{wickets} in {overs} overs at {rr} runs per over."
    h2 = (
        f"Boundary count: {facts['fours']} fours and {facts['sixes']} sixes "
        f"({facts['dotBalls']} dot balls)."
    )
    if top_over:
        h3 = (
            f"Biggest over: Over {top_over['over']} produced {top_over['runs']} runs "
            f"({facts['extras']} total extras)."
        )
    else:
        h3 = f"Discipline: {facts['extras']} extras conceded ({facts['wides']} wides)."
    return summary, [h1, h2, h3]


def generate_innings_summary(facts: dict[str, Any]) -> tuple[str, list[str], str]:
    """Generate a short summary and 3 highlights strictly from innings facts."""
    fallback_sum, fallback_highlights = fallback_innings_summary(facts)
    client = _get_client()
    if client is None:
        return fallback_sum, fallback_highlights, "fallback"

    system_instruction = (
        "You are Krikbuzz Live's cricket analyst. Given INNINGS_FACTS JSON, write a brief "
        "1-sentence innings summary and EXACTLY 3 concise highlights (each under 18 words). "
        "Use ONLY numbers and facts present in INNINGS_FACTS. NEVER invent player names. "
        'Reply ONLY with strict JSON: {"summary": "...", "highlights": ["...", "...", "..."]}.'
    )

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=f"INNINGS_FACTS:\n{json.dumps(facts)}",
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.3,
                max_output_tokens=220,
                response_mime_type="application/json",
            ),
        )
        parsed = json.loads((response.text or "").strip())
        summary = str(parsed.get("summary") or "").strip() or fallback_sum
        raw_highlights = parsed.get("highlights")
        highlights = (
            [str(item).strip() for item in raw_highlights if str(item).strip()][:3]
            if isinstance(raw_highlights, list)
            else []
        )
        for fallback_item in fallback_highlights:
            if len(highlights) >= 3:
                break
            highlights.append(fallback_item)
        return summary, highlights[:3], "gemini"
    except Exception as exc:
        print(f"[AI] Gemini innings summary failed: {exc}")
        return fallback_sum, fallback_highlights, "fallback"
