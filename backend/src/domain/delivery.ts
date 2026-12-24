export type Delivery = {
  event: "DOT" | "SINGLE" | "TWO" | "THREE" | "FOUR" | "SIX" | "WICKET" | "WIDE";
  runs: number;
  extras: number;
  wicket: boolean;
  isLegal: boolean;
};

export function generateDelivery(random: () => number = Math.random): Delivery {
  const roll = random();
  if (roll < 0.04) return { event: "WIDE", runs: 1, extras: 1, wicket: false, isLegal: false };
  if (roll < 0.09) return { event: "WICKET", runs: 0, extras: 0, wicket: true, isLegal: true };
  const [event, runs] = roll < 0.40 ? ["DOT", 0] as const
    : roll < 0.69 ? ["SINGLE", 1] as const
    : roll < 0.81 ? ["TWO", 2] as const
    : roll < 0.83 ? ["THREE", 3] as const
    : roll < 0.95 ? ["FOUR", 4] as const
    : ["SIX", 6] as const;
  return { event, runs, extras: 0, wicket: false, isLegal: true };
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function advanceScore(
  score: { runs: number; wickets: number; legalBalls: number },
  delivery: Delivery,
) {
  const runs = score.runs + delivery.runs;
  const wickets = score.wickets + Number(delivery.wicket);
  const legalBalls = score.legalBalls + Number(delivery.isLegal);
  const overEnded = legalBalls > score.legalBalls && legalBalls % 6 === 0;
  const inningsEnded = wickets >= 10 || legalBalls >= 120;
  return {
    runs, wickets, legalBalls,
    overs: formatOvers(legalBalls),
    runRate: legalBalls === 0 ? 0 : Math.round(runs * 600 / legalBalls) / 100,
    overEnded, inningsEnded,
  };
}

export function nextOver(innings: number, over: number) {
  return over === 19 ? { innings: innings + 1, over: 0 } : { innings, over: over + 1 };
}
