import type { AuthService, UserRole } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export class AuthError extends Error {
  constructor(public readonly status: 400 | 401 | 403 | 409, message: string) {
    super(message);
  }
}

function getJwtSecret(): string {
  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
}

function generateToken(id: string, role: UserRole) {
  return jwt.sign({ sub: id, role }, getJwtSecret(), { expiresIn: "7d" });
}

function isUniqueEmailError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export const authService: AuthService = {
  async signup({ email, password, name }) {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new AuthError(409, "Email already registered");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          email,
          name,
          passwordHash,
          role: "fan",
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });
    } catch (error) {
      if (isUniqueEmailError(error)) {
        throw new AuthError(409, "Email already registered");
      }
      throw error;
    }

    const token = generateToken(user.id, user.role);

    return {
      token,
      user,
    };
  },

  async login({ email, password }) {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new AuthError(401, "Invalid email or password");
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new AuthError(401, "Invalid email or password");
    }

    const token = generateToken(user.id, user.role);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  },
};
