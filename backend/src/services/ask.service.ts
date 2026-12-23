import type  { AskService } from "../routes/contracts.js";
import { matches } from "./match.service.js";
export const askService: AskService = {
  ask(matchId, question) {
    const match = matches.find(m => m.id === matchId);

    if (!match) {
      return "Match not found";
    }

    const text = question.toLowerCase();

    if (/\bscore\b/.test(text)) {
      return `${match.homeTeam} are ${match.runs}/${match.wickets} in ${match.overs} overs.`;
    }

    if (text.includes("run rate")) {
      return `Current run rate is ${match.runRate}.`;
    }

    if (text.includes("overs")) {
      return `Current overs are ${match.overs}.`;
    }

    return "This question cannot be answered from the available data.";
  }
};