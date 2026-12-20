'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  useSupabaseRealtime,
  useRealtimeTableSubscription,
  TableEventPayload,
} from '@/providers/SupabaseRealtimeProvider';
import {
  AlertTriangle,
  Phone,
  CheckCircle,
  X,
  Clock,
  BellRing,
  ShieldAlert,
  Loader2,
  Sparkles,
  Calendar,
  User,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface EscalationTicket {
  id: string;
  created_at: string;
  patient_name?: string | null;
  patient_phone?: string | null;
  treatment_name?: string | null;
  treatment_date?: string | null;
  reason: string;
  status: 'open' | 'resolved';
  resolved_at?: string | null;
  resolution_notes?: string | null;
  caller_phone?: string | null;
  caller_name?: string | null;
  call_id?: string | null;
  call_log_id?: string | null;
  call_logs?: {
    caller_phone?: string;
    [key: string]: any;
  } | null;
  [key: string]: any;
}

export type Escalation = EscalationTicket;

/**
 * Extracts phone number with resilient fallback
 */
export const extractCallerPhone = (ticket: EscalationTicket | null | undefined): string => {
  if (!ticket) return 'N/A';
  return (
    ticket.patient_phone ||
    ticket.call_logs?.caller_phone ||
    ticket.caller_phone ||
    ticket.phone ||
    ticket.caller_number ||
    'N/A'
  );
};

/**
 * Extracts patient / caller name
 */
export const extractCallerName = (ticket: EscalationTicket | null | undefined): string => {
  if (!ticket) return '';
  return (
    ticket.patient_name ||
    ticket.caller_name ||
    ticket.client_name ||
    ticket.name ||
    ''
  );
};

/**
 * Synthesizes a soft alert chime using the browser Web Audio API
 */
function playSoftAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    const playTone = (freq: number, startTime: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.15, startTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    // Ascending soft chime
    playTone(587.33, now, 0.35);
    playTone(880.0, now + 0.12, 0.45);
    playTone(1174.66, now + 0.24, 0.65);
  } catch (e) {
    console.warn('Web Audio API chime could not play:', e);
  }
}

function formatTimestamp(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return isoString;
  }
}

function formatTreatmentDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function EscalationAlertModal() {
  const { supabase, revalidate } = useSupabaseRealtime();

  const [openTickets, setOpenTickets] = useState<EscalationTicket[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [resolutionNotes, setResolutionNotes] = useState<string>('');

  const activeTicket = openTickets[0] || null;
  const previousStateRef = useRef<EscalationTicket[]>([]);

  const cleanPhone = useCallback((phone: string | null | undefined): string => {
    return (phone || '').replace(/\D/g, '');
  }, []);

  // ── Initial Fetch of Open Escalations ──────────────────────────────────────
  const fetchOpenTickets = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('escalations')
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setOpenTickets(data as EscalationTicket[]);
      }
    } catch (err) {
      console.error('Failed to fetch open escalations:', err);
    }
  }, [supabase]);

  useEffect(() => {
    fetchOpenTickets();
  }, [fetchOpenTickets]);

  // ── Auto-resolve open escalations for a booked patient ──────────────────────
  const autoResolveEscalationsForPhone = useCallback(
    async (phone: string) => {
      if (!phone) return;
      const targetPhoneClean = cleanPhone(phone);
      if (!targetPhoneClean) return;

      setOpenTickets((prev) =>
        prev.filter((t) => cleanPhone(extractCallerPhone(t)) !== targetPhoneClean)
      );

      try {
        const { data: openEscs, error: fetchErr } = await supabase
          .from('escalations')
          .select('id, patient_phone, caller_phone, phone')
          .eq('status', 'open');

        if (!fetchErr && openEscs && openEscs.length > 0) {
          const matchingIds = openEscs
            .filter((e) => cleanPhone(extractCallerPhone(e as any)) === targetPhoneClean)
            .map((e) => e.id);

          if (matchingIds.length > 0) {
            await supabase
              .from('escalations')
              .update({
                status: 'resolved',
                resolved_at: new Date().toISOString(),
                resolution_notes: 'Auto-resolved: Appointment successfully booked',
              })
              .in('id', matchingIds);

            revalidate('escalations');
          }
        }
      } catch (err) {
        console.error('[EscalationAlertModal] auto-resolve error:', err);
      }
    },
    [supabase, cleanPhone, revalidate]
  );

  // ── Realtime CDC Subscription for Appointments (Auto-resolve on Booking) ───
  useRealtimeTableSubscription<any>(
    'appointments',
    useCallback(
      (payload: TableEventPayload<any>) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const appt = payload.new;
          const status = (appt?.status || '').replace(/['"`]/g, '').trim().toLowerCase();
          const validStatuses = ['confirmed', 'booked', 'scheduled', 'rescheduled'];

          if (validStatuses.includes(status) && appt?.phone) {
            autoResolveEscalationsForPhone(appt.phone);
          }
        }
      },
      [autoResolveEscalationsForPhone]
    )
  );

  // ── Realtime CDC Subscription for Escalations ──────────────────────────────
  useRealtimeTableSubscription<EscalationTicket>(
    'escalations',
    useCallback(
      async (payload: TableEventPayload<EscalationTicket>) => {
        if (payload.eventType === 'INSERT') {
          const newTicket = payload.new as EscalationTicket;
          if (newTicket.status === 'open') {
            const ticketPhone = extractCallerPhone(newTicket);

            // Check if an appointment was already booked for this phone
            if (ticketPhone && ticketPhone !== 'N/A') {
              try {
                const { data: existingAppts } = await supabase
                  .from('appointments')
                  .select('id, status, phone')
                  .eq('phone', ticketPhone);

                const hasConfirmedBooking = existingAppts?.some((a) => {
                  const st = (a.status || '').replace(/['"`]/g, '').trim().toLowerCase();
                  return ['confirmed', 'booked', 'scheduled', 'rescheduled'].includes(st);
                });

                if (hasConfirmedBooking) {
                  await supabase
                    .from('escalations')
                    .update({
                      status: 'resolved',
                      resolved_at: new Date().toISOString(),
                      resolution_notes: 'Auto-resolved: Valid booking confirmed in appointments table',
                    })
                    .eq('id', newTicket.id);

                  revalidate('escalations');
                  return;
                }
              } catch (err) {
                console.warn('[EscalationAlertModal] check appointment existence error:', err);
              }
            }

            setOpenTickets((prev) => {
              const exists = prev.some((t) => t.id === newTicket.id);
              if (exists) return prev;
              return [newTicket, ...prev];
            });
            playSoftAlertChime();
          }
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as EscalationTicket;
          setOpenTickets((prev) => {
            if (updated.status === 'resolved') {
              return prev.filter((t) => t.id !== updated.id);
            }
            return prev.map((t) => (t.id === updated.id ? updated : t));
          });
        } else if (payload.eventType === 'DELETE') {
          const oldRow = payload.old as Partial<EscalationTicket>;
          if (oldRow?.id) {
            setOpenTickets((prev) => prev.filter((t) => t.id !== oldRow.id));
          }
        }
      },
      [supabase, revalidate]
    )
  );

  // ── Dismiss (Snooze) ───────────────────────────────────────────────────────
  const handleDismiss = () => {
    if (!activeTicket) return;
    setOpenTickets((prev) => prev.filter((t) => t.id !== activeTicket.id));
    setResolutionNotes('');
    setErrorMessage(null);
  };

  // ── Mark as Resolved ───────────────────────────────────────────────────────
  const handleMarkAsResolved = async () => {
    if (!activeTicket || isResolving) return;

    const targetTicket = activeTicket;
    const notesToSubmit = resolutionNotes.trim();

    previousStateRef.current = [...openTickets];

    setOpenTickets((prev) => prev.filter((t) => t.id !== targetTicket.id));
    setResolutionNotes('');
    setErrorMessage(null);
    setIsResolving(true);

    try {
      const updatePayload: Record<string, any> = {
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        resolution_notes: notesToSubmit || 'Resolved by front desk staff',
      };

      const { error } = await supabase
        .from('escalations')
        .update(updatePayload)
        .eq('id', targetTicket.id);

      if (error) {
        throw error;
      }

      revalidate('escalations');
    } catch (err: any) {
      console.error('Failed to resolve escalation, rolling back state:', err);
      setOpenTickets(previousStateRef.current);
      setResolutionNotes(notesToSubmit);
      setErrorMessage(
        err?.message || 'Network error: Failed to update escalation. Restored ticket state.'
      );
    } finally {
      setIsResolving(false);
    }
  };

  // Extract fields directly from activeTicket
  const patientPhone = activeTicket?.patient_phone || extractCallerPhone(activeTicket);
  const patientName = activeTicket?.patient_name || extractCallerName(activeTicket) || 'Patient';
  const treatmentName = activeTicket?.treatment_name;
  const treatmentDate = activeTicket?.treatment_date;

  return (
    <Dialog.Root
      open={!!activeTicket}
      onOpenChange={(open) => {
        if (!open) handleDismiss();
      }}
    >
      <Dialog.Portal>
        {/* Blurred backdrop with fade transition */}
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

        {/* Floating centered container */}
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 overflow-y-auto pointer-events-none">
          {activeTicket && (
            <Dialog.Content
              className="pointer-events-auto my-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-red-500/40 bg-zinc-950/95 shadow-2xl shadow-red-950/50 backdrop-blur-xl text-zinc-100 ring-1 ring-red-500/20 outline-none animate-in fade-in-0 zoom-in-95 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
            >
              {/* ── Top Alert Banner ── */}
              <div className="relative flex items-center justify-between border-b border-red-500/30 bg-gradient-to-r from-red-950/80 via-red-900/40 to-zinc-900/90 px-4 py-3 sm:px-6">
                <div className="absolute inset-0 bg-red-500/5 animate-pulse" />

                <div className="relative flex items-center gap-3">
                  <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-400 ring-1 ring-red-500/40 shadow-inner">
                    <ShieldAlert className="h-5 w-5" />
                    <span className="absolute -top-1 -right-1 flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-80" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-red-300 border border-red-500/30">
                        <BellRing className="h-3 w-3 animate-bounce" /> Action Required
                      </span>
                      {openTickets.length > 1 && (
                        <span className="rounded-md bg-zinc-800/80 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                          {openTickets.length} pending
                        </span>
                      )}
                    </div>
                    <Dialog.Title className="text-sm sm:text-base font-semibold text-white mt-0.5">
                      Urgent Voice AI Medical Escalation
                    </Dialog.Title>
                    <Dialog.Description className="sr-only">
                      Urgent patient medical escalation requiring front-desk review and action
                    </Dialog.Description>
                  </div>
                </div>

                {/* Dismiss button */}
                <Dialog.Close asChild>
                  <button
                    id="escalation-dismiss-btn"
                    onClick={handleDismiss}
                    className="cursor-pointer relative rounded-lg p-1.5 text-zinc-400 transition-all duration-200 hover:bg-zinc-800/80 hover:text-white hover:scale-105 active:scale-95 outline-none"
                    title="Dismiss banner"
                    aria-label="Dismiss escalation banner"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </Dialog.Close>
              </div>

              {/* ── Error Banner ── */}
              {errorMessage && (
                <div className="flex items-center justify-between gap-2 border-b border-red-500/30 bg-red-900/30 px-5 py-2.5 text-xs text-red-300">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                    <span>{errorMessage}</span>
                  </div>
                  <button
                    onClick={() => setErrorMessage(null)}
                    className="cursor-pointer text-red-300 hover:text-white underline font-medium"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* ── Main Details Grid ── */}
              <div className="p-4 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  
                  {/* Patient Name & Caller Phone Card */}
                  <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <User className="h-3.5 w-3.5 text-zinc-400" />
                        Patient &amp; Phone
                      </div>
                      <p className="mt-1 text-sm sm:text-base font-bold text-zinc-100 truncate">
                        {patientName}
                      </p>
                      <p className="text-xs font-mono font-semibold text-emerald-400 mt-0.5">
                        {patientPhone}
                      </p>
                    </div>
                    <a
                      href={patientPhone !== 'N/A' ? `tel:${patientPhone}` : '#'}
                      id="escalation-callback-btn"
                      className={`cursor-pointer flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition-all hover:bg-emerald-500/25 hover:scale-105 active:scale-95 shrink-0 ${
                        patientPhone === 'N/A' ? 'pointer-events-none opacity-50 cursor-not-allowed' : ''
                      }`}
                    >
                      <Phone className="h-3.5 w-3.5" /> Call Back
                    </a>
                  </div>

                  {/* Treatment Info Card */}
                  <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                          Treatment Info
                        </span>
                        {treatmentDate && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 font-mono">
                            <Calendar className="h-3 w-3 text-zinc-400" />
                            {formatTreatmentDate(treatmentDate)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-bold text-zinc-100">
                        {treatmentName || 'General Consultation / Treatment'}
                      </p>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <Clock className="h-3 w-3 text-zinc-500" />
                      <span>Logged at {formatTimestamp(activeTicket.created_at)}</span>
                    </div>
                  </div>
                </div>

                {/* Escalation Reason */}
                <div className="rounded-xl border border-red-500/25 bg-red-950/20 p-4 space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                    Escalation Reason
                  </span>
                  <p className="text-sm font-medium leading-relaxed text-zinc-100 pt-0.5">
                    &ldquo;{activeTicket.reason}&rdquo;
                  </p>
                </div>

                {/* Resolution Notes Input */}
                <div>
                  <label
                    htmlFor="escalation-notes"
                    className="block text-xs font-medium text-zinc-400 mb-1"
                  >
                    Front Desk Resolution Notes <span className="text-zinc-600">(optional)</span>
                  </label>
                  <textarea
                    id="escalation-notes"
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="e.g. Contacted patient immediately, assessed post-treatment symptoms, rescheduled appointment..."
                    rows={2}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 text-xs sm:text-sm text-zinc-100 placeholder-zinc-600 transition-colors focus:border-emerald-500/70 focus:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-emerald-500/70"
                  />
                </div>

                {/* ── Footer Actions ── */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
                  <Dialog.Close asChild>
                    <button
                      onClick={handleDismiss}
                      type="button"
                      className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 outline-none cursor-pointer"
                    >
                      Snooze / Dismiss
                    </button>
                  </Dialog.Close>

                  <div className="flex items-center gap-2">
                    <button
                      id="escalation-resolve-btn"
                      onClick={handleMarkAsResolved}
                      disabled={isResolving}
                      className="cursor-pointer flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs sm:text-sm font-semibold text-zinc-950 shadow-lg shadow-emerald-950/50 transition-all hover:bg-emerald-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isResolving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Updating...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle className="h-4 w-4" />
                          <span>Mark as Resolved</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </Dialog.Content>
          )}
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// Named alias export for compatibility
export { EscalationAlertModal as UrgentEscalationModal };

