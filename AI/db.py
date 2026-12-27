from typing import Any
import uuid
import psycopg   
from psycopg.rows import dict_row   
from config import DATABASE_URL


def _connect() -> psycopg.Connection[dict[str, Any]]:
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is not configured")
    return psycopg.connect(DATABASE_URL, row_factory=dict_row)


def get_match(match_id: str) -> dict[str, Any] | None:
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                "id", "homeTeam", "awayTeam", "format", "venue", "status",
                "runs", "wickets", "overs", "runRate", "currentInnings", "legalBalls"
            FROM "Match"
            WHERE "id" = %s
            """,
            (match_id,),
        )
        return cur.fetchone()


def get_ball_with_match(match_id: str, seq: int) -> tuple[dict[str, Any], dict[str, Any]] | None:
    match = get_match(match_id)
    if not match:
        return None
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                "id", "matchId", "seq", "runs", "extras", "wicket", "isLegal",
                "innings", "over", "ballInOver", "event", "commentary"
            FROM "Ball"
            WHERE "matchId" = %s AND "seq" = %s
            """,
            (match_id, seq),
        )
        ball = cur.fetchone()
    if not ball:
        return None
    return match, ball


def save_ball_commentary(match_id: str, seq: int, commentary: str) -> None:
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(
            """
            UPDATE "Ball"
            SET "commentary" = %s
            WHERE "matchId" = %s AND "seq" = %s
            """,
            (commentary, match_id, seq),
        )
        conn.commit()


def get_match_balls(match_id: str) -> list[dict[str, Any]]:
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                "seq", "runs", "extras", "wicket", "isLegal",
                "innings", "over", "ballInOver", "event", "commentary"
            FROM "Ball"
            WHERE "matchId" = %s
            ORDER BY "seq" ASC
            """,
            (match_id,),
        )
        return list(cur.fetchall())


def build_match_facts(match: dict[str, Any], balls: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute exact, verifiable cricket statistics directly from stored DB rows."""
    current_innings = int(match["currentInnings"])
    batting_team = match["homeTeam"] if current_innings % 2 == 1 else match["awayTeam"]
    bowling_team = match["awayTeam"] if current_innings % 2 == 1 else match["homeTeam"]

    innings_stats: dict[int, dict[str, Any]] = {}
    over_totals: dict[str, dict[str, Any]] = {}

    total_fours = 0
    total_sixes = 0
    total_wides = 0
    total_dots = 0
    total_wickets = 0
    total_runs = 0
    total_extras = 0

    for ball in balls:
        inn = int(ball["innings"])
        over_num = int(ball["over"]) + 1  # 1-based for natural language
        runs = int(ball["runs"])
        extras = int(ball["extras"])
        wicket = bool(ball["wicket"])
        is_legal = bool(ball["isLegal"])
        event = str(ball["event"] or "")

        total_runs += runs
        total_extras += extras
        if wicket:
            total_wickets += 1
        if event == "WIDE":
            total_wides += 1
        if event == "FOUR" or (is_legal and not wicket and runs == 4 and extras == 0):
            total_fours += 1
        if event == "SIX" or (is_legal and not wicket and runs == 6 and extras == 0):
            total_sixes += 1
        if is_legal and not wicket and runs == 0:
            total_dots += 1

        inn_entry = innings_stats.setdefault(
            inn,
            {
                "innings": inn,
                "team": match["homeTeam"] if inn % 2 == 1 else match["awayTeam"],
                "runs": 0,
                "wickets": 0,
                "legalBalls": 0,
                "extras": 0,
                "wides": 0,
                "fours": 0,
                "sixes": 0,
                "dotBalls": 0,
            },
        )
        inn_entry["runs"] += runs
        inn_entry["extras"] += extras
        if wicket:
            inn_entry["wickets"] += 1
        if is_legal:
            inn_entry["legalBalls"] += 1
        if event == "WIDE":
            inn_entry["wides"] += 1
        if event == "FOUR" or (is_legal and not wicket and runs == 4 and extras == 0):
            inn_entry["fours"] += 1
        if event == "SIX" or (is_legal and not wicket and runs == 6 and extras == 0):
            inn_entry["sixes"] += 1
        if is_legal and not wicket and runs == 0:
            inn_entry["dotBalls"] += 1

        over_key = f"Innings {inn}, Over {over_num}"
        over_entry = over_totals.setdefault(
            over_key, {"innings": inn, "over": over_num, "runs": 0, "wickets": 0}
        )
        over_entry["runs"] += runs
        if wicket:
            over_entry["wickets"] += 1

    for entry in innings_stats.values():
        lb = entry["legalBalls"]
        entry["overs"] = f"{lb // 6}.{lb % 6}"
        entry["runRate"] = 0.0 if lb == 0 else round(entry["runs"] * 6 / lb, 2)

    current_inn_stats = innings_stats.get(current_innings)
    last_ball = balls[-1] if balls else None
    highest_over = max(over_totals.values(), key=lambda o: o["runs"], default=None)
    recent_overs = list(over_totals.values())[-5:]

    return {
        "match": {
            "id": match["id"],
            "homeTeam": match["homeTeam"],
            "awayTeam": match["awayTeam"],
            "format": match["format"],
            "venue": match["venue"],
            "status": match["status"],
        },
        "currentState": {
            "innings": current_innings,
            "battingTeam": batting_team,
            "bowlingTeam": bowling_team,
            "runs": match["runs"],
            "wickets": match["wickets"],
            "overs": match["overs"],
            "runRate": match["runRate"],
            "legalBalls": match["legalBalls"],
            "statsThisInnings": current_inn_stats,
        },
        "allTimeTotalsStored": {
            "totalBallsRecorded": len(balls),
            "runs": total_runs,
            "wickets": total_wickets,
            "extras": total_extras,
            "wides": total_wides,
            "fours": total_fours,
            "sixes": total_sixes,
            "dotBalls": total_dots,
        },
        "inningsSummaries": list(innings_stats.values()),
        "recentOvers": recent_overs,
        "highestScoringOver": highest_over,
        "lastBall": last_ball,
        "playerDataAvailable": False,
        "note": (
            "Individual batter and bowler names are NOT stored in the database yet. "
            "If asked who the top scorer, bowler, or wicket-taker is, refuse honestly "
            "because player-level data is not available."
        ),
    }


def get_innings_balls(match_id: str, innings: int) -> list[dict[str, Any]]:
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                "seq", "runs", "extras", "wicket", "isLegal",
                "innings", "over", "ballInOver", "event"
            FROM "Ball"
            WHERE "matchId" = %s AND "innings" = %s
            ORDER BY "seq" ASC
            """,
            (match_id, innings),
        )
        return list(cur.fetchall())


def build_innings_facts(
    match: dict[str, Any], balls: list[dict[str, Any]], innings: int
) -> dict[str, Any]:
    batting_team = match["homeTeam"] if innings % 2 == 1 else match["awayTeam"]
    bowling_team = match["awayTeam"] if innings % 2 == 1 else match["homeTeam"]

    runs = 0
    wickets = 0
    legal_balls = 0
    extras = 0
    wides = 0
    fours = 0
    sixes = 0
    dot_balls = 0
    over_totals: dict[int, dict[str, int]] = {}
    wicket_overs: list[str] = []

    for ball in balls:
        r = int(ball["runs"])
        ex = int(ball["extras"])
        wkt = bool(ball["wicket"])
        legal = bool(ball["isLegal"])
        ev = str(ball["event"] or "")
        ov = int(ball["over"])

        runs += r
        extras += ex
        if wkt:
            wickets += 1
            ball_num = int(ball["ballInOver"]) if legal else max(0, int(ball["ballInOver"]) - 1)
            wicket_overs.append(f"{ov}.{ball_num}")
        if legal:
            legal_balls += 1
        if ev == "WIDE":
            wides += 1
        if ev == "FOUR" or (legal and not wkt and r == 4 and ex == 0):
            fours += 1
        if ev == "SIX" or (legal and not wkt and r == 6 and ex == 0):
            sixes += 1
        if legal and not wkt and r == 0:
            dot_balls += 1

        entry = over_totals.setdefault(ov, {"over": ov + 1, "runs": 0, "wickets": 0})
        entry["runs"] += r
        if wkt:
            entry["wickets"] += 1

    overs = f"{legal_balls // 6}.{legal_balls % 6}"
    run_rate = 0.0 if legal_balls == 0 else round(runs * 6 / legal_balls, 2)
    top_over = max(over_totals.values(), key=lambda o: o["runs"], default=None)

    return {
        "matchId": match["id"],
        "innings": innings,
        "battingTeam": batting_team,
        "bowlingTeam": bowling_team,
        "format": match["format"],
        "runs": runs,
        "wickets": wickets,
        "overs": overs,
        "runRate": run_rate,
        "fours": fours,
        "sixes": sixes,
        "extras": extras,
        "wides": wides,
        "dotBalls": dot_balls,
        "topOver": top_over,
        "wicketOvers": wicket_overs,
    }


def save_innings_summary(
    match_id: str,
    innings: int,
    batting_team: str,
    runs: int,
    wickets: int,
    overs: str,
    summary: str,
    highlights: list[str],
) -> dict[str, Any]:
    row_id = uuid.uuid4().hex
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO "InningsSummary" (
                "id", "matchId", "innings", "battingTeam", "runs", "wickets",
                "overs", "summary", "highlights"
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT ("matchId", "innings")
            DO UPDATE SET
                "battingTeam" = EXCLUDED."battingTeam",
                "runs" = EXCLUDED."runs",
                "wickets" = EXCLUDED."wickets",
                "overs" = EXCLUDED."overs",
                "summary" = EXCLUDED."summary",
                "highlights" = EXCLUDED."highlights"
            RETURNING
                "id", "matchId", "innings", "battingTeam", "runs", "wickets",
                "overs", "summary", "highlights", "createdAt"
            """,
            (row_id, match_id, innings, batting_team, runs, wickets, overs, summary, highlights),
        )
        saved = cur.fetchone()
        conn.commit()
    assert saved is not None
    return dict(saved)
