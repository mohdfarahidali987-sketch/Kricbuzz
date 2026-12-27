from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
import uvicorn

from config import AI_PORT, DATABASE_URL, GEMINI_MODEL
from db import (
    build_innings_facts,
    build_match_facts,
    get_ball_with_match,
    get_innings_balls,
    get_match,
    get_match_balls,
    save_ball_commentary,
    save_innings_summary,
)
from gemini_client import (
    answer_question,
    generate_commentary,
    generate_innings_summary,
    is_gemini_configured,
    moderate_message,
)

app = FastAPI(title="Krikbuzz Live AI Service", version="1.0.0")


class CommentaryRequest(BaseModel):
    match_id: str = Field(..., min_length=1)
    seq: int = Field(..., ge=1)


class AskRequest(BaseModel):
    match_id: str = Field(..., min_length=1)
    question: str = Field(..., min_length=1, max_length=500)


class ModerateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)


class InningsSummaryRequest(BaseModel):
    match_id: str = Field(..., min_length=1)
    innings: int = Field(..., ge=1)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "gemini_configured": is_gemini_configured(),
        "db_configured": bool(DATABASE_URL),
        "model": GEMINI_MODEL,
    }


@app.post("/commentary")
def create_commentary(payload: CommentaryRequest):
    try:
        row = get_ball_with_match(payload.match_id, payload.seq)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database error: {exc}") from exc

    if row is None:
        raise HTTPException(status_code=404, detail="Match or ball not found")

    match, ball = row
    commentary, source = generate_commentary(match, ball)

    try:
        save_ball_commentary(payload.match_id, payload.seq, commentary)
    except Exception as exc:
        print(f"[AI] Could not persist commentary for {payload.match_id}#{payload.seq}: {exc}")

    return {
        "matchId": payload.match_id,
        "seq": payload.seq,
        "commentary": commentary,
        "source": source,
    }


@app.post("/ask")
def ask_match(payload: AskRequest):
    try:
        match = get_match(payload.match_id)
        if match is None:
            raise HTTPException(status_code=404, detail="Match not found")
        balls = get_match_balls(payload.match_id)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database error: {exc}") from exc

    facts = build_match_facts(match, balls)
    answer, source = answer_question(facts, payload.question)
    return {"answer": answer, "source": source}


@app.post("/moderate")
def moderate(payload: ModerateRequest):
    allowed, reason, source = moderate_message(payload.text)
    return {"allowed": allowed, "reason": reason, "source": source}


@app.post("/innings-summary")
def create_innings_summary(payload: InningsSummaryRequest):
    try:
        match = get_match(payload.match_id)
        if match is None:
            raise HTTPException(status_code=404, detail="Match not found")
        balls = get_innings_balls(payload.match_id, payload.innings)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database error: {exc}") from exc

    if not balls:
        raise HTTPException(status_code=404, detail="No deliveries found for this innings")

    facts = build_innings_facts(match, balls, payload.innings)
    summary, highlights, source = generate_innings_summary(facts)

    try:
        saved = save_innings_summary(
            match_id=payload.match_id,
            innings=payload.innings,
            batting_team=facts["battingTeam"],
            runs=facts["runs"],
            wickets=facts["wickets"],
            overs=facts["overs"],
            summary=summary,
            highlights=highlights,
        )
    except Exception as exc:
        print(f"[AI] Could not persist innings summary: {exc}")
        saved = {
            "id": f"{payload.match_id}-{payload.innings}",
            "matchId": payload.match_id,
            "innings": payload.innings,
            "battingTeam": facts["battingTeam"],
            "runs": facts["runs"],
            "wickets": facts["wickets"],
            "overs": facts["overs"],
            "summary": summary,
            "highlights": highlights,
        }

    return {"summary": saved, "source": source}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=AI_PORT, reload=True)
