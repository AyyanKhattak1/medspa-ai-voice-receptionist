'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSupabaseRealtime } from '@/providers/SupabaseRealtimeProvider';
import { formatAppointmentTime } from '@/lib/utils/formatDate';
import {
  X,
  Phone,
  Clock,
  CalendarDays,
  Loader2,
  Mic,
  AlertTriangle,
  CheckCircle2,
  MinusCircle,
  Bot,
  User,
  FileText,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import type { Appointment } from './AppointmentsTable';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TranscriptEntry {
  speaker: 'ava' | 'caller' | 'assistant' | 'user' | string;
  text: string;
  timestamp?: string;
}

export interface CallRecord {
  id: string;
  vapi_call_id?: string | null;
  phone: string;
  outcome?: string | null;
  duration_sec?: number | null;
  created_at: string;
  summary?: string | null;
  transcript?: TranscriptEntry[] | string | null;
  cost?: number | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDuration(seconds: number | undefined | null): string {
  if (!seconds || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/**
 * Normalizes raw transcript data into structured speech entries
 */
function resolveTranscript(record: CallRecord): TranscriptEntry[] {
  if (Array.isArray(record.transcript) && record.transcript.length > 0) {
    return record.transcript.map((item) => ({
      speaker:
        item.speaker === 'assistant' || item.speaker === 'ava' || item.speaker === 'bot'
          ? 'ava'
          : 'caller',
      text: item.text || (item as any).message || '',
      timestamp: item.timestamp,
    }));
  }

  const raw = typeof record.transcript === 'string' ? record.transcript : '';
  if (!raw) return [];

  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const avaMatch = line.match(/^(Ava|AVA|AI Assistant|AI|Assistant|Bot)[:\s]+(.+)/i);
      if (avaMatch) return { speaker: 'ava', text: avaMatch[2].trim() };
      const callerMatch = line.match(/^(Caller|User|Patient|Client|Customer)[:\s]+(.+)/i);
      if (callerMatch) return { speaker: 'caller', text: callerMatch[2].trim() };
      return { speaker: 'caller', text: line };
    });
}

function resolveSentiment(record: CallRecord): {
  label: string;
  icon: React.ReactNode;
  cls: string;
} {
  const raw = (record.outcome || '').toLowerCase();
  if (raw.includes('positive') || raw === 'booked' || raw === 'rescheduled' || raw === 'confirmed') {
    return {
      label: 'Booked / Confirmed',
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
    };
  }
  if (raw.includes('escalat') || raw.includes('negative') || raw.includes('urgent') || raw.includes('human')) {
    return {
      label: 'Escalated / Urgent',
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
      cls: 'bg-amber-500/10 text-amber-400 border-amber-500/25',
    };
  }
  return {
    label: record.outcome || 'Completed',
    icon: <MinusCircle className="h-3.5 w-3.5" />,
    cls: 'bg-zinc-800/80 text-zinc-400 border-zinc-700/60',
  };
}

// ─── Transcript Dialogue Bubble ───────────────────────────────────────────────

function TranscriptBubble({ entry, index }: { entry: TranscriptEntry; index: number }) {
  const isAva = entry.speaker === 'ava';

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.4) }}
      className={`flex gap-3 ${isAva ? 'flex-row' : 'flex-row-reverse'}`}
    >
      {/* Avatar Icon */}
      <div
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-all shadow-sm ${
          isAva
            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 ring-1 ring-emerald-500/20'
            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
        }`}
      >
        {isAva ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
      </div>

      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${isAva ? 'items-start' : 'items-end'}`}>
        {/* Speaker Label */}
        <div className="flex items-center gap-1.5 px-0.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              isAva
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-zinc-800/90 text-zinc-400 border border-zinc-700/60'
            }`}
          >
            {isAva ? 'AI Assistant (Ava)' : 'Client'}
          </span>
          {entry.timestamp && (
            <span className="text-[10px] text-zinc-500 font-mono">{entry.timestamp}</span>
          )}
        </div>

        {/* Message Bubble: subtle green accents for Ava vs muted gray for Client */}
        <div
          className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed shadow-md ${
            isAva
              ? 'bg-emerald-950/20 text-zinc-100 border border-emerald-500/20 rounded-tl-sm'
              : 'bg-zinc-900/90 text-zinc-200 border border-zinc-800 rounded-tr-sm'
          }`}
        >
          <p className="whitespace-pre-wrap">{entry.text}</p>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Main Drawer Component ────────────────────────────────────────────────────

interface CallDetailsDrawerProps {
  appointment: Appointment;
  onClose: () => void;
  onResendSms?: (appointment: Appointment) => void | Promise<void>;
  onTriggerCall?: (appointment: Appointment) => void | Promise<void>;
  isSendingSms?: boolean;
  isCallingOut?: boolean;
}

export default function CallDetailsDrawer({
  appointment,
  onClose,
}: CallDetailsDrawerProps) {
  const { supabase } = useSupabaseRealtime();
  const [callRecord, setCallRecord] = useState<CallRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Normalise phone to strip non-digits for flexible matching
  const cleanPhoneDigits = (p: string | null | undefined) => (p || '').replace(/\D/g, '');

  const fetchCallRecord = useCallback(async () => {
    setIsLoading(true);
    setNotFound(false);

    try {
      // 1. If appointment has explicit call_log_id or call_id, query by primary key
      const directCallId = (appointment as any).call_log_id || (appointment as any).call_id;
      if (directCallId) {
        const { data: directMatch, error: directErr } = await supabase
          .from('call_logs')
          .select('id, vapi_call_id, phone, outcome, duration_sec, created_at, summary, transcript, cost')
          .eq('id', directCallId)
          .single();

        if (!directErr && directMatch) {
          setCallRecord(directMatch as CallRecord);
          setIsLoading(false);
          return;
        }
      }

      // 2. Fetch call records to match by phone number
      const { data, error } = await supabase
        .from('call_logs')
        .select('id, vapi_call_id, phone, outcome, duration_sec, created_at, summary, transcript, cost')
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (data && data.length > 0) {
        const apptPhoneDigits = cleanPhoneDigits(appointment.phone);
        // Find matching call log by stripped phone digits or exact string
        const match = data.find((r) => {
          if (!r.phone) return false;
          return (
            r.phone === appointment.phone ||
            cleanPhoneDigits(r.phone) === apptPhoneDigits
          );
        });

        if (match) {
          setCallRecord(match as CallRecord);
        } else {
          // Fallback to most recent call if available as proximity fallback
          setCallRecord(data[0] as CallRecord);
        }
      } else {
        setNotFound(true);
      }
    } catch (err) {
      console.error('[CallDetailsDrawer] fetch error:', err);
      setNotFound(true);
    } finally {
      setIsLoading(false);
    }
  }, [supabase, appointment]);

  useEffect(() => {
    fetchCallRecord();
  }, [fetchCallRecord]);

  // Close on Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const transcript = callRecord ? resolveTranscript(callRecord) : [];
  const sentiment = callRecord ? resolveSentiment(callRecord) : null;
  const summaryText = callRecord?.summary || 'AI voice call completed';

  const formattedCallTime = callRecord?.created_at
    ? formatAppointmentTime(callRecord.created_at, 'MMM d, yyyy · h:mm a')
    : appointment.start_time
    ? formatAppointmentTime(appointment.start_time, 'MMM d, yyyy · h:mm a')
    : '—';

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-zinc-950 shadow-2xl shadow-black/80 border-l border-zinc-800 text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Drawer Header ── */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-800 bg-zinc-950/95 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 border border-violet-500/25 text-violet-400">
                <Phone className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-zinc-100">
                  {appointment.client_name}
                </h3>
                <p className="text-xs text-emerald-400 font-mono font-medium">
                  {appointment.phone || callRecord?.phone || 'No phone recorded'}
                </p>
              </div>
            </div>

            {/* Sub details: Service & Provider */}
            <div className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
              <span className="font-medium text-zinc-300">{appointment.service_type}</span>
              {appointment.provider && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span>{appointment.provider}</span>
                </>
              )}
            </div>
          </div>

          {/* Close button */}
          <button
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 transition-colors"
            title="Close Drawer (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ── Scrollable Content Area ── */}
        <div className="flex-1 overflow-y-auto space-y-5 px-5 py-4">

          {/* Loading state */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center gap-3 py-20 text-zinc-400">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
              <p className="text-xs font-medium">Loading Voice AI interaction log…</p>
            </div>
          )}

          {/* Not Found state */}
          {!isLoading && notFound && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 py-16 px-6 text-center">
              <FileText className="h-8 w-8 text-zinc-600" />
              <p className="text-sm font-semibold text-zinc-200">No linked call record found</p>
              <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
                No call logs matched <span className="font-mono text-zinc-200">{appointment.phone}</span>.
              </p>
            </div>
          )}

          {/* Loaded Call Details */}
          {!isLoading && callRecord && (
            <>
              {/* ── Metrics / Info Strip ── */}
              <div className="grid grid-cols-3 gap-2.5">
                {/* Duration */}
                <div className="flex flex-col gap-1 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Clock className="h-3.5 w-3.5 text-zinc-400" />
                    Duration
                  </div>
                  <p className="text-sm font-bold text-zinc-100">
                    {fmtDuration(callRecord.duration_sec)}
                  </p>
                </div>

                {/* Date & Time */}
                <div className="flex flex-col gap-1 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    <CalendarDays className="h-3.5 w-3.5 text-zinc-400" />
                    Timestamp
                  </div>
                  <p className="text-[11px] font-medium text-zinc-200 truncate" title={formattedCallTime}>
                    {formattedCallTime}
                  </p>
                </div>

                {/* Sentiment / Outcome */}
                <div className="flex flex-col gap-1 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Mic className="h-3.5 w-3.5 text-zinc-400" />
                    Outcome
                  </div>
                  {sentiment && (
                    <span
                      className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold truncate ${sentiment.cls}`}
                    >
                      {sentiment.icon}
                      {sentiment.label}
                    </span>
                  )}
                </div>
              </div>

              {/* ── Call Summary Badge Card ── */}
              {summaryText && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Call Summary
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-200">
                    {summaryText}
                  </p>
                </div>
              )}

              {/* ── Transcript Section ── */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-emerald-400" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      Interaction Dialogue
                    </h4>
                  </div>
                  {transcript.length > 0 && (
                    <span className="rounded-full bg-zinc-900 border border-zinc-800 px-2.5 py-0.5 text-[10px] font-medium text-zinc-400">
                      {transcript.length} exchange{transcript.length !== 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                {transcript.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/40 py-10 text-zinc-500">
                    <FileText className="h-6 w-6 text-zinc-600" />
                    <p className="text-xs">No transcript dialogue found for this call</p>
                  </div>
                ) : (
                  <div className="space-y-3.5 pt-1">
                    {transcript.map((entry, i) => (
                      <TranscriptBubble key={i} entry={entry} index={i} />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="shrink-0 border-t border-zinc-800 bg-zinc-950 px-5 py-3.5 flex items-center justify-between text-xs text-zinc-400">
          <span className="text-[11px] text-zinc-500 font-mono">
            {callRecord?.id ? `ID: ${callRecord.id.slice(0, 8)}…` : 'Voice Engine'}
          </span>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-zinc-800 hover:bg-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors"
          >
            Close
          </button>
        </div>
      </motion.aside>
    </>
  );
}
