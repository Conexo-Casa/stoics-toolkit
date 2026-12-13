import { lazy, Suspense } from "react";
import { BrowserRouter, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { BookOpen, GraduationCap, ListChecks, Settings as Gear, Sun } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/hooks/useAuth";
import { PasswordRecovery } from "@/components/PasswordRecovery";
import { cn } from "@/lib/utils";

const Today = lazy(() => import("@/pages/Today"));
const Mentor = lazy(() => import("@/pages/Mentor"));
const Lesson = lazy(() => import("@/pages/Lesson"));
const Checklist = lazy(() => import("@/pages/Checklist"));
const Library = lazy(() => import("@/pages/Library"));
const Reader = lazy(() => import("@/pages/Reader"));
const Settings = lazy(() => import("@/pages/Settings"));
const SignIn = lazy(() => import("@/pages/SignIn"));

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });

const TABS = [
  { to: "/", label: "Today", icon: Sun, end: true },
  { to: "/mentor", label: "Mentor", icon: GraduationCap },
  { to: "/checklist", label: "Checklist", icon: ListChecks },
  { to: "/library", label: "Library", icon: BookOpen },
  { to: "/settings", label: "Settings", icon: Gear },
];

function TabBar() {
  const loc = useLocation();
  if (loc.pathname.startsWith("/signin")) return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  isActive ? "text-bronze" : "text-muted-foreground hover:text-foreground",
                )
              }
            >
              <Icon className="h-6 w-6" aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const Loading = () => <div className="p-8 text-center text-muted-foreground">Loading…</div>;

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <main className="tabbar-pad mx-auto min-h-screen max-w-xl">
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Today />} />
                  <Route path="/mentor" element={<Mentor />} />
                  <Route path="/mentor/:id" element={<Lesson />} />
                  <Route path="/checklist" element={<Checklist />} />
                  <Route path="/library" element={<Library />} />
                  <Route path="/library/:work" element={<Reader />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/signin" element={<SignIn />} />
                  <Route path="*" element={<Today />} />
                </Routes>
              </Suspense>
            </main>
            <TabBar />
            <Toaster position="top-center" />
            <PasswordRecovery />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
