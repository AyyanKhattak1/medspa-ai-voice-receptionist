export const dynamic = 'force-dynamic';
export const revalidate = 0;

import AppointmentsTable from '@/components/AppointmentsTable';
import CallLogsViewer from '@/components/CallLogsViewer';
import KpiMetricsBar from '@/components/KpiMetricsBar';
import LiveCalendarView from '@/components/LiveCalendarView';
import { Activity, Radio, Sparkles } from 'lucide-react';

// ─── Header ──────────────────────────────────────────────────────────────────

function DashboardHeader() {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-950/50 ring-1 ring-emerald-400/30">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-100 flex items-center gap-2">
            Wellness Spa
            <span className="text-sm font-normal text-zinc-400">
              Voice AI Command
            </span>
          </h1>
          <p className="text-xs font-medium text-zinc-400">{dateStr}</p>
        </div>
      </div>

      {/* Live status pill: Ava Engine active + Live Monitoring */}
      <div className="flex items-center gap-2.5 self-start rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 shadow-[0_0_16px_rgba(16,185,129,0.12)] backdrop-blur-sm sm:self-auto">
        {/* Pulsing dot */}
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
        </span>
        <Activity className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        <span className="text-xs font-semibold tracking-wide text-emerald-300">
          Ava Engine: Active
        </span>
        <span className="h-3 w-px bg-emerald-500/30" />
        <Radio className="h-3 w-3 text-emerald-400/80 shrink-0" />
        <span className="text-[11px] font-medium text-emerald-400">Live Monitoring</span>
      </div>
    </header>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  return (
    /*
     * Full-viewport dark canvas with a subtle dot-grid pattern.
     * All component cards use backdrop-blur-md over this base.
     */
    <div
      className="relative min-h-screen bg-zinc-950 text-zinc-100"
      style={{
        backgroundImage: `radial-gradient(circle, rgba(63,63,70,0.4) 1px, transparent 1px)`,
        backgroundSize: '28px 28px',
      }}
    >
      {/* Top gradient wash */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-emerald-950/20 via-transparent to-transparent" />

      <div className="relative mx-auto max-w-screen-2xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">

        {/* ── 1. Header bar ── */}
        <DashboardHeader />

        {/* ── 2. Key Performance Indicators (Bento Grid layout) ── */}
        <div>
          <SectionLabel>Key Performance Indicators</SectionLabel>
          <KpiMetricsBar />
        </div>

        {/* ── 3. Main content: Appointments table (left, 2/3) + Today's Schedule sidebar (right, 1/3) ── */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

          {/* Appointments table — 2/3 width, primary front-desk view */}
          <div className="lg:col-span-2 space-y-2">
            <SectionLabel>Appointments</SectionLabel>
            <AppointmentsTable />
          </div>

          {/* Today's Schedule sidebar — 1/3 width, sticky so it stays visible while scrolling */}
          <div className="lg:col-span-1 space-y-2">
            <SectionLabel>Today's Schedule</SectionLabel>
            <div className="lg:sticky lg:top-6">
              <LiveCalendarView />
            </div>
          </div>
        </div>

        {/* ── 4. Call Logs ── */}
        <div>
          <SectionLabel>Call Logs</SectionLabel>
          <CallLogsViewer />
        </div>

        {/* Footer */}
        <footer className="border-t border-zinc-800/80 pt-5 pb-2 text-center text-xs text-zinc-400">
          Wellness Spa Dashboard · Powered by UqabAI™ &amp; Supabase Realtime
        </footer>
      </div>
    </div>
  );
}

// ─── Section Label helper ─────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
      {children}
    </p>
  );
}
