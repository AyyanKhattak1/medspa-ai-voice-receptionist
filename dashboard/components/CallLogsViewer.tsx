'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Phone,
  Clock,
  CalendarDays,
  X,
  Mic,
  ChevronRight,
  PhoneIncoming,
  RefreshCw,
  Sparkles,
  FileText,
  DollarSign,
  Search,
  User,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCallLogs } from '@/lib/hooks/useCallLogs';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface TranscriptEntry {
  speaker: 'ava' | 'caller' | 'assistant' | 'user' | string;
  text: string;
  timestamp?: string;
}

/** Matches the columns in the call_logs Supabase table including optional Vapi metadata */
export interface CallLog {
  id: string;
  vapi_call_id?: string | null;
  phone?: string | null;
  caller_name?: string | null;
  customer_name?: string | null;
  patient_name?: string | null;
  name?: string | null;
  caller_phone?: string | null;
  customer_phone?: string | null;
  patient_phone?: string | null;
  caller_number?: string | null;
  metadata?: any;
  outcome?: string | null;
  duration_sec?: number | null;
  created_at: string;
  summary?: string | null;
  transcript?: TranscriptEntry[] | string | null;
  cost?: number | null;
  [key: string]: any;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getCallerDetails(log: CallLog): {
  name: string | null;
  phone: string;
  hasPhone: boolean;
} {
  const rawPhone =
    log.phone ||
    log.caller_phone ||
    log.customer_phone ||
    log.patient_phone ||
    log.caller_number ||
    log.metadata?.phone ||
    log.metadata?.caller_phone ||
    log.metadata?.customer?.phone ||
    '';

  let rawName =
    log.caller_name ||
    log.customer_name ||
    log.patient_name ||
    log.name ||
    log.metadata?.caller_name ||
    log.metadata?.customer?.name ||
    log.metadata?.customer_name ||
    log.metadata?.patient_name ||
    log.metadata?.name ||
    null;

  if (typeof rawName === 'string') {
    rawName = rawName.trim();
    if (
      !rawName ||
      rawName.toLowerCase() === 'null' ||
      rawName.toLowerCase() === 'undefined' ||
      rawName.toLowerCase() === 'unknown' ||
      rawName.toLowerCase() === 'unknown caller'
    ) {
      rawName = null;
    }
  }

  const phone = rawPhone ? rawPhone.trim() : '';

  return {
    name: rawName,
    phone: phone || '—',
    hasPhone: Boolean(phone && phone !== '—'),
  };
}

function fmtDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function getSummaryText(log: CallLog): string {
  return log.summary || 'AI voice call completed';
}

/**
 * Normalizes transcript data into structured speech entries.
 * Handles both JSON array format and plain "Speaker: text" line format.
 */
function resolveTranscript(log: CallLog): TranscriptEntry[] {
  if (Array.isArray(log.transcript) && log.transcript.length > 0) {
    return log.transcript.map((item) => ({
      speaker:
        item.speaker === 'assistant' || item.speaker === 'ava' || item.speaker === 'bot'
          ? 'ava'
          : 'caller',
      text: item.text || (item as any).message || '',
      timestamp: item.timestamp,
    }));
  }

  const rawText = typeof log.transcript === 'string' ? log.transcript : '';
  if (!rawText) return [];

  return rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const avaMatch = line.match(/^(Ava|AVA|AI|Assistant|Bot)[:\s]+(.+)/i);
      if (avaMatch) return { speaker: 'ava', text: avaMatch[2].trim() };
      const callerMatch = line.match(/^(Caller|User|Patient|Client|Customer)[:\s]+(.+)/i);
      if (callerMatch) return { speaker: 'caller', text: callerMatch[2].trim() };
      return { speaker: 'caller', text: line };
    });
}

// ─── Outcome Badge ────────────────────────────────────────────────────────────

const OUTCOME_STYLES: Record<string, { cls: string; label: string }> = {
  booked:      { cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25', label: 'Booked' },
  rescheduled: { cls: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25',         label: 'Rescheduled' },
  escalated:   { cls: 'bg-amber-500/10 text-amber-400 border-amber-500/25',       label: 'Escalated' },
  completed:   { cls: 'bg-zinc-800/80 text-zinc-300 border-zinc-700/60',          label: 'Completed' },
};

function OutcomeBadge({ outcome }: { outcome?: string | null }) {
  const key = (outcome || '').toLowerCase();
  const style = OUTCOME_STYLES[key] ?? {
    cls: 'bg-zinc-800/80 text-zinc-300 border-zinc-700/60',
    label: outcome || 'Completed',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.cls}`}
    >
      {style.label}
    </span>
  );
}

// ─── Transcript Bubble ────────────────────────────────────────────────────────

function TranscriptBubble({ entry }: { entry: TranscriptEntry }) {
  const isAva = entry.speaker === 'ava' || entry.speaker === 'assistant';

  return (
    <div className={`flex ${isAva ? 'justify-start' : 'justify-end'} gap-2`}>
      {isAva && (
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-xs font-bold text-violet-300 ring-1 ring-violet-500/30">
          A
        </div>
      )}
      <div
        className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
          isAva
            ? 'rounded-tl-sm bg-zinc-800/90 text-zinc-100 border border-zinc-700/50'
            : 'rounded-tr-sm bg-sky-950/40 text-sky-100 border border-sky-500/30'
        }`}
      >
        <div className="mb-1 flex items-center justify-between gap-3">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider ${
              isAva ? 'text-violet-400' : 'text-sky-400'
            }`}
          >
            {isAva ? 'Ava Voice AI' : 'Caller'}
          </span>
          {entry.timestamp && (
            <span className="text-[10px] text-zinc-500">{entry.timestamp}</span>
          )}
        </div>
        <p className="text-zinc-200">{entry.text}</p>
      </div>
      {!isAva && (
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-xs font-bold text-sky-300 ring-1 ring-sky-500/30">
          C
        </div>
      )}
    </div>
  );
}

// ─── Call Details Slide-Over Drawer ──────────────────────────────────────────

interface CallDrawerProps {
  log: CallLog;
  onClose: () => void;
}

function CallDrawer({ log, onClose }: CallDrawerProps) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const entries = resolveTranscript(log);
  const summaryText = getSummaryText(log);
  const { name: callerName, phone: callerPhone, hasPhone } = getCallerDetails(log);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Slide-over Drawer Panel */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          className="w-screen max-w-lg flex flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl text-zinc-100"
          role="dialog"
          aria-modal="true"
        >
          {/* ── Header ── */}
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-6 py-4 bg-zinc-900/80">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20">
                <Mic className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">
                  {callerName || (hasPhone ? callerPhone : 'Call Log Details')}
                </h3>
                <p className="text-xs text-zinc-400 font-mono">
                  {callerName && hasPhone ? `${callerPhone} · ` : ''}
                  {fmtDate(log.created_at)}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="cursor-pointer rounded-lg p-2 text-zinc-400 transition-all duration-200 hover:bg-zinc-800 hover:text-white hover:scale-105 active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* ── Meta Chips ── */}
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/80 px-6 py-3 bg-zinc-900/40">
            <span className="flex items-center gap-1.5 rounded-lg bg-zinc-800/80 px-2.5 py-1 text-xs text-zinc-300 font-medium">
              <Clock className="h-3.5 w-3.5 text-zinc-400" />
              {fmtDuration(log.duration_sec)}
            </span>
            <span className="flex items-center gap-1.5 rounded-lg bg-zinc-800/80 px-2.5 py-1 text-xs text-zinc-300 font-medium">
              <CalendarDays className="h-3.5 w-3.5 text-zinc-400" />
              {fmtTime(log.created_at)}
            </span>
            {log.cost != null && (
              <span className="flex items-center gap-1.5 rounded-lg bg-zinc-800/80 px-2.5 py-1 text-xs text-zinc-300 font-medium">
                <DollarSign className="h-3.5 w-3.5 text-zinc-400" />
                ${log.cost.toFixed(3)}
              </span>
            )}
            <OutcomeBadge outcome={log.outcome} />
          </div>

          {/* ── Scrollable Body ── */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* AI Summary Card */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Call Summary</span>
              </div>
              <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                {summaryText}
              </p>
            </div>

            {/* Full Call Transcript */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <FileText className="h-3.5 w-3.5 text-zinc-500" />
                  Full Transcript ({entries.length} messages)
                </span>
              </div>

              {entries.length > 0 ? (
                <div className="space-y-3">
                  {entries.map((entry, idx) => (
                    <TranscriptBubble key={idx} entry={entry} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-zinc-600 rounded-xl border border-dashed border-zinc-800 p-6 text-center">
                  <Mic className="h-8 w-8 mb-2 text-zinc-700" />
                  <p className="text-xs font-medium text-zinc-400">
                    No transcript available for this call
                  </p>
                  <p className="text-[11px] text-zinc-600 mt-0.5">
                    Transcripts generated during active calls will appear here.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* ── Footer ── */}
          <div className="border-t border-zinc-800 bg-zinc-900/60 px-6 py-3 flex items-center justify-between text-xs text-zinc-500">
            <span>Powered by Ava Voice AI</span>
            <button
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-zinc-700/60 bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

// ─── Skeleton Row ─────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="border-b border-zinc-800/60">
      {[...Array(6)].map((_, i) => (
        <td key={i} className="px-4 py-4">
          <div className="h-3.5 w-full animate-pulse rounded-md bg-zinc-800" />
        </td>
      ))}
    </tr>
  );
}

// ─── CallLogsViewer Main Component ─────────────────────────────────────────────

export default function CallLogsViewer() {
  const { callLogs: logs, isLoading, selectedEscalation, refetch: fetchLogs } = useCallLogs();
  const [selected, setSelected] = useState<CallLog | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Auto-surface escalation in drawer if an incoming call requires escalation
  useEffect(() => {
    if (selectedEscalation) {
      setSelected(selectedEscalation);
    }
  }, [selectedEscalation]);

  // Filter logs dynamically across caller name, phone, and AI summary content
  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;

    return logs.filter((log) => {
      const { name, phone } = getCallerDetails(log);
      const summary = (log.summary || '').toLowerCase();
      const outcome = (log.outcome || '').toLowerCase();

      const nameMatch = name ? name.toLowerCase().includes(q) : false;
      const phoneMatch = phone ? phone.toLowerCase().includes(q) : false;
      const summaryMatch = summary.includes(q);
      const outcomeMatch = outcome.includes(q);

      return nameMatch || phoneMatch || summaryMatch || outcomeMatch;
    });
  }, [logs, searchQuery]);

  return (
    <>
      <div className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-900/80 backdrop-blur-md shadow-xl overflow-hidden">
        {/* Header with Title & Search Bar */}
        <div className="flex flex-col gap-3 border-b border-zinc-800/80 px-5 py-4 bg-zinc-900/90 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20">
              <PhoneIncoming className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Call Logs &amp; Recordings</h2>
              <p className="text-xs font-medium text-zinc-400">
                {isLoading
                  ? 'Loading…'
                  : searchQuery.trim()
                  ? `${filteredLogs.length} of ${logs.length} call${logs.length !== 1 ? 's' : ''} found`
                  : `${logs.length} call${logs.length !== 1 ? 's' : ''} recorded`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {/* Search Input Bar */}
            <div className="relative flex-1 sm:w-64 md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id="call-logs-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search caller, phone, summary…"
                className="w-full rounded-xl border border-zinc-800/80 bg-zinc-950/90 py-2 pl-9 pr-8 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/50 focus:outline-none focus:ring-1 focus:ring-emerald-500/50 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="cursor-pointer absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 transition-colors"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Refresh button */}
            <button
              onClick={fetchLogs}
              className="cursor-pointer rounded-lg p-2 text-zinc-400 transition-all duration-200 hover:bg-zinc-800 hover:text-zinc-200 hover:scale-105 active:scale-95 shrink-0"
              title="Refresh call logs"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800/80 text-left bg-zinc-950/40">
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Caller
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  AI Summary
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Duration
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Date &amp; Time
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Outcome
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 text-right">
                  Details
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && [...Array(5)].map((_, i) => <SkeletonRow key={i} />)}

              {!isLoading &&
                filteredLogs.map((log) => {
                  const { name: callerName, phone: callerPhone, hasPhone } = getCallerDetails(log);

                  return (
                    <tr
                      key={log.id}
                      className="group cursor-pointer border-b border-zinc-800/60 transition-colors hover:bg-zinc-800/40"
                      onClick={() => setSelected(log)}
                    >
                      {/* Caller: Name & Phone number details */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20 group-hover:bg-emerald-500/20 group-hover:text-emerald-300 transition-colors">
                            {callerName ? (
                              <User className="h-4 w-4" />
                            ) : (
                              <Phone className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <div className="flex flex-col">
                            {callerName ? (
                              <>
                                <span className="text-xs font-semibold text-zinc-100 group-hover:text-white transition-colors">
                                  {callerName}
                                </span>
                                <span className="font-mono text-[11px] text-zinc-400">
                                  {callerPhone}
                                </span>
                              </>
                            ) : hasPhone ? (
                              <>
                                <span className="font-mono text-xs font-medium text-zinc-200 group-hover:text-white transition-colors">
                                  {callerPhone}
                                </span>
                                <span className="text-[11px] text-zinc-400">
                                  Unknown Caller
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-medium text-zinc-300">
                                  Unknown Caller
                                </span>
                                <span className="font-mono text-[11px] text-zinc-400">
                                  —
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* AI Summary (log.summary) */}
                      <td className="px-4 py-4 max-w-xs sm:max-w-md">
                        <p className="truncate text-xs font-medium text-zinc-300">
                          {log.summary || '—'}
                        </p>
                      </td>

                      {/* Duration (log.duration_sec) */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                          <Clock className="h-3.5 w-3.5 text-zinc-400" />
                          {fmtDuration(log.duration_sec)}
                        </span>
                      </td>

                      {/* Date & Time (log.created_at) */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-xs text-zinc-200 font-medium">
                            {fmtDate(log.created_at)}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            {fmtTime(log.created_at)}
                          </span>
                        </div>
                      </td>

                      {/* Outcome (log.outcome) */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <OutcomeBadge outcome={log.outcome} />
                      </td>

                      {/* Detail chevron */}
                      <td className="px-4 py-4 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 group-hover:text-emerald-300 transition-colors">
                          View
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </td>
                    </tr>
                  );
                })}

              {/* Initial / Default Empty state */}
              {!isLoading && logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-3 text-zinc-500">
                      <PhoneIncoming className="h-10 w-10 text-zinc-600" />
                      <p className="text-sm font-semibold text-zinc-300">No call logs yet</p>
                      <p className="text-xs text-zinc-400">
                        Calls handled by Ava AI will appear here automatically.
                      </p>
                    </div>
                  </td>
                </tr>
              )}

              {/* Search query yields no results */}
              {!isLoading && logs.length > 0 && filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-3 text-zinc-500">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-800/80 text-zinc-400 ring-1 ring-zinc-700/50">
                        <Search className="h-6 w-6 text-zinc-500" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-200">
                        No matching call logs found
                      </p>
                      <p className="text-xs text-zinc-400 max-w-sm">
                        No call records matched &ldquo;<span className="text-zinc-200 font-medium">{searchQuery}</span>&rdquo;. Try searching for a different caller name, phone number, or summary keyword.
                      </p>
                      <button
                        onClick={() => setSearchQuery('')}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/70 bg-zinc-800/80 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-700 hover:text-white transition-all shadow-sm cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Clear Search
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Call Details Slide-over Drawer */}
      <AnimatePresence>
        {selected && (
          <CallDrawer log={selected} onClose={() => setSelected(null)} />
        )}
      </AnimatePresence>
    </>
  );
}
