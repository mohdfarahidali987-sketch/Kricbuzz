import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";

interface LayoutProps {
  title?: string;
  children: ReactNode;
}

export function Layout({ title = "Krikbuzz Live", children }: LayoutProps) {
  const { user, logout, ready } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    if (router.pathname === "/login" || router.pathname === "/signup") {
      void router.push("/");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#eff2f5] text-slate-900">
      <Head>
        <title>{title}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <header className="sticky top-0 z-40 bg-[#009270] text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-5 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-extrabold tracking-tight text-lg whitespace-nowrap rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#009270] text-sm font-black shadow-xs"
              >
                K
              </span>
              <span>krikbuzz</span>
              <span className="hidden sm:inline-block rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider leading-none">
                Live
              </span>
            </Link>

            <nav aria-label="Main navigation" className="hidden sm:flex items-center gap-1 text-sm font-medium">
              <Link
                href="/"
                className={`rounded px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                  router.pathname === "/" ? "bg-white/20 text-white" : "text-white/90 hover:bg-white/10"
                }`}
              >
                Matches
              </Link>
              <Link
                href="/matches/demo"
                className={`rounded px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                  router.asPath.startsWith("/matches/demo")
                    ? "bg-white/20 text-white"
                    : "text-white/90 hover:bg-white/10"
                }`}
              >
                Live Demo
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 text-sm">
            {ready && user ? (
              <>
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                  <span className="truncate max-w-[120px]">{user.name}</span>
                  {user.role === "admin" && (
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-900">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  href={`/login?next=${encodeURIComponent(router.asPath)}`}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold text-white/95 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  Log in
                </Link>
                <Link
                  href={`/signup?next=${encodeURIComponent(router.asPath)}`}
                  className="rounded-md bg-white px-3 py-1.5 text-xs font-bold text-[#007a5e] shadow-xs transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4 sm:py-5">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-3 text-center text-xs text-slate-500">
        Krikbuzz Live · Real-time Cricket Match Centre
      </footer>
    </div>
  );
}
