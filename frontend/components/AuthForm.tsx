import Link from "next/link";
import { useRouter } from "next/router";
import { useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface AuthFormProps {
  mode: "login" | "signup";
}

export function AuthForm({ mode }: AuthFormProps) {
  const isSignup = mode === "signup";
  const router = useRouter();
  const { setSession } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextPath =
    typeof router.query.next === "string" && router.query.next.startsWith("/")
      ? router.query.next
      : "/matches/demo";

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (isSignup && !name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Email and password are required.");
      return;
    }
    if (isSignup && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const session = isSignup
        ? await api.signup({ name: name.trim(), email: email.trim(), password })
        : await api.login({ email: email.trim(), password });
      setSession(session);
      await router.push(nextPath);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Authentication failed. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-100 bg-[#009270] px-6 py-4 text-white">
        <h1 className="text-lg font-extrabold tracking-tight">
          {isSignup ? "Create your fan account" : "Welcome back"}
        </h1>
        <p className="mt-0.5 text-xs text-white/90">
          {isSignup
            ? "Sign up to predict overs, join fan chat, and track your rank."
            : "Log in to make predictions and see your points on the board."}
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {isSignup && (
          <div>
            <label htmlFor="auth-name" className="block text-xs font-bold text-slate-700">
              Name
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#009270] focus:outline-none focus:ring-2 focus:ring-[#009270]/25"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-xs font-bold text-slate-700">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#009270] focus:outline-none focus:ring-2 focus:ring-[#009270]/25"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-bold text-slate-700">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isSignup ? "Minimum 8 characters" : "Enter password"}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#009270] focus:outline-none focus:ring-2 focus:ring-[#009270]/25"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-[#009270] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#007a5e] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] focus-visible:ring-offset-1 cursor-pointer"
        >
          {submitting
            ? isSignup
              ? "Creating account…"
              : "Logging in…"
            : isSignup
              ? "Sign up"
              : "Log in"}
        </button>

        <p className="text-center text-xs text-slate-600">
          {isSignup ? (
            <>
              Already have an account?{" "}
              <Link
                href={`/login?next=${encodeURIComponent(nextPath)}`}
                className="font-bold text-[#007a5e] hover:underline"
              >
                Log in
              </Link>
            </>
          ) : (
            <>
              New to Krikbuzz Live?{" "}
              <Link
                href={`/signup?next=${encodeURIComponent(nextPath)}`}
                className="font-bold text-[#007a5e] hover:underline"
              >
                Create an account
              </Link>
            </>
          )}
        </p>
      </form>
    </div>
  );
}
