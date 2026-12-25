import { expect, test } from "@jest/globals";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { authenticateToken, createRequireAdmin } from "../src/middleware/auth.js";

function mockResponse() {
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: undefined };
  const res = {
    locals: {} as Record<string, unknown>,
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  };
  return { res: res as unknown as Response, state };
}

test("authenticateToken verifies sub claim and rejects missing or malformed tokens", () => {
  const previous = process.env["JWT_SECRET"];
  process.env["JWT_SECRET"] = "test-secret";
  try {
    const next = (() => { called = true; }) as NextFunction;
    let called = false;

    const missing = mockResponse();
    authenticateToken({ headers: {} } as Request, missing.res, next);
    expect(missing.state.statusCode).toBe(401);
    expect(called).toBe(false);

    const legacyToken = jwt.sign({ id: "user-1" }, "test-secret");
    const legacy = mockResponse();
    authenticateToken({ headers: { authorization: `Bearer ${legacyToken}` } } as Request, legacy.res, next);
    expect(legacy.state.statusCode).toBe(401);
    expect(called).toBe(false);

    const validToken = jwt.sign({ sub: "user-1", role: "admin" }, "test-secret");
    const valid = mockResponse();
    authenticateToken({ headers: { authorization: `Bearer ${validToken}` } } as Request, valid.res, next);
    expect(called).toBe(true);
    expect(valid.res.locals.userId).toBe("user-1");
    expect(valid.res.locals.userRole).toBe("admin");
  } finally {
    if (previous === undefined) delete process.env["JWT_SECRET"];
    else process.env["JWT_SECRET"] = previous;
  }
});

test("createRequireAdmin enforces admin role strictly", async () => {
  const guard = createRequireAdmin(async (userId) => {
    if (userId === "admin-1") return "admin";
    if (userId === "fan-1") return "fan";
    return null;
  });

  const run = async (userId?: string) => {
    const mock = mockResponse();
    if (userId) mock.res.locals.userId = userId;
    let nextCalled = false;
    await new Promise<void>((resolve) => {
      const done = () => { nextCalled = true; resolve(); };
      const origJson = mock.res.json.bind(mock.res);
      mock.res.json = (payload: unknown) => {
        const result = origJson(payload);
        resolve();
        return result;
      };
      void guard({} as Request, mock.res, done);
    });
    return { statusCode: mock.state.statusCode, nextCalled };
  };

  expect(await run()).toEqual({ statusCode: 401, nextCalled: false });
  expect(await run("missing")).toEqual({ statusCode: 401, nextCalled: false });
  expect(await run("fan-1")).toEqual({ statusCode: 403, nextCalled: false });
  expect(await run("admin-1")).toEqual({ statusCode: 200, nextCalled: true });
});
