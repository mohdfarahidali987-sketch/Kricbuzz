import { test, expect } from "@jest/globals";
import { advanceScore, formatOvers, generateDelivery, nextOver } from "../src/domain/delivery.js";

test("wide adds a run without consuming a legal ball", () => {
  const wide = generateDelivery(() => 0.01);
  expect(wide.event).toBe("WIDE");
  const result = advanceScore({ runs: 10, wickets: 1, legalBalls: 5 }, wide);
  expect(result.runs).toBe(11);
  expect(result.legalBalls).toBe(5);
  expect(result.overs).toBe("0.5");
  expect(result.overEnded).toBe(false);
});

test("sixth legal ball completes the over and calculates the run rate", () => {
  const four = generateDelivery(() => 0.9);
  const result = advanceScore({ runs: 8, wickets: 0, legalBalls: 5 }, four);
  expect(result.runs).toBe(12);
  expect(result.overs).toBe("1.0");
  expect(result.runRate).toBe(12);
  expect(result.overEnded).toBe(true);
});

test("wickets and the T20 limit end an innings", () => {
  const wicket = generateDelivery(() => 0.05);
  const result = advanceScore({ runs: 80, wickets: 9, legalBalls: 63 }, wicket);
  expect(result.wickets).toBe(10);
  expect(result.inningsEnded).toBe(true);
  const last = advanceScore({ runs: 150, wickets: 5, legalBalls: 119 }, generateDelivery(() => 0.5));
  expect(last.overs).toBe("20.0");
  expect(last.inningsEnded).toBe(true);
});

test("over numbering advances across innings", () => {
  expect(formatOvers(17)).toBe("2.5");
  expect(nextOver(1, 0)).toEqual({ innings: 1, over: 1 });
  expect(nextOver(1, 19)).toEqual({ innings: 2, over: 0 });
  expect(nextOver(2, 19)).toEqual({ innings: 3, over: 0 });
});
