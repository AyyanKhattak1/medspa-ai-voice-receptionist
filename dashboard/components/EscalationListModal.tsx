'use client';

import React, { useCallback, useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useSupabaseRealtime } from '@/providers/SupabaseRealtimeProvider';
import {
  AlertTriangle,
  CheckCircle,
  Phone,
  X,
  Loader2,
  Clock,
  User,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';
import { SimpleTooltip } from './ui/tooltip';

export interface EscalationRow {
  id: string;
  created_at: string;
  patient_name?: string | null;
  patient_phone?: string | null;
  caller_name?: string | null;
  caller_phone?: string | null;
  phone?: string | null;
  treatment_name?: string | null;
  reason: string;
  status: 'open' | 'resolved';
  resolved_at?: string | null;
  resolution_notes?: string | null;
  [key: string]: any;
}

export interface EscalationListModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResolved?: (ticketId: string) => void;
}

const TIME_ZONE = 'America/New_York';

export default function EscalationListModal({
  isOpen,
  onClose,
  onResolved,
}: EscalationListModalProps) {
  const { supabase, revalidate } = useSupabaseRealtime();
  const [tickets, setTickets] = useState<EscalationRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Fetch open escalations from Supabase
  const fetchOpenTickets = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('escalations')
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setTickets(data as EscalationRow[]);
      }
    } catch (err) {
      console.error('[EscalationListModal] fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    if (isOpen) {
      fetchOpenTickets();
    }
  }, [isOpen, fetchOpenTickets]);

  // Realtime subscription for escalations table updates
  useEffect(() => {
    if (!isOpen) return;

    const channel = supabase
      .channel('escalation-modal-table-listener')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escalations' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const newRow = payload.new as EscalationRow;
            if (newRow.status === 'open') {
              setTickets((prev) => [newRow, ...prev.filter((t) => t.id !== newRow.id)]);
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as EscalationRow;
            if (updated.status === 'resolved') {
              setTickets((prev) => prev.filter((t) => t.id !== updated.id));
            } else {
              setTickets((prev) =>
                prev.map((t) => (t.id === updated.id ? updated : t))
              );
            }
          } else if (payload.eventType === 'DELETE') {
            const oldId = payload.old?.id;
            if (oldId) {
              setTickets((prev) => prev.filter((t) => t.id !== oldId));
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOpen, supabase]);

  // Mark a single escalation as resolved
  const handleMarkResolved = async (ticketId: string) => {
    if (resolvingId) return;
    setResolvingId(ticketId);

    // Optimistic UI update
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    if (onResolved) {
      onResolved(ticketId);
    }

    try {
      const { error } = await supabase
        .from('escalations')
        .update({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          resolution_notes: 'Resolved via KPI Escalations Modal',
        })
        .eq('id', ticketId);

      if (error) {
        console.error('Error resolving escalation:', error);
        // Rollback on error
        await fetchOpenTickets();
      } else {
        revalidate('escalations');
      }
    } catch (err) {
      console.error('Failed to resolve escalation:', err);
      await fetchOpenTickets();
    } finally {
      setResolvingId(null);
    }
  };

  const formatTicketTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      return formatInTimeZone(d, TIME_ZONE, 'MMM d, h:mm a');
    } catch {
      return isoString;
    }
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {/* Backdrop */}
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

        {/* Modal Container */}
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto pointer-events-none">
          <Dialog.Content
            className="pointer-events-auto my-auto w-full max-w-4xl overflow-hidden rounded-3xl border border-amber-500/30 bg-zinc-950/95 shadow-2xl shadow-amber-950/30 backdrop-blur-xl text-zinc-100 ring-1 ring-amber-500/20 outline-none animate-in fade-in-0 zoom-in-95 duration-200"
          >
            {/* ── Header ── */}
            <div className="flex items-center justify-between border-b border-zinc-800 bg-gradient-to-r from-amber-950/50 via-zinc-900/80 to-zinc-900 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-inner">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <Dialog.Title className="text-base font-bold text-white">
                      Open Medical Escalations
                    </Dialog.Title>
                    <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-300 border border-amber-500/30">
                      {tickets.length} Active
                    </span>
                  </div>
                  <Dialog.Description className="text-xs text-zinc-400 mt-0.5">
                    Live triage queue requiring immediate front desk staff review and action
                  </Dialog.Description>
                </div>
              </div>

              <Dialog.Close asChild>
                <button
                  onClick={onClose}
                  className="cursor-pointer rounded-xl p-2 text-zinc-400 transition-all hover:bg-zinc-800 hover:text-white"
                  title="Close modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            {/* ── Content Table ── */}
            <div className="max-h-[60vh] overflow-x-auto overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-900/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="px-5 py-3.5">Patient Name</th>
                    <th className="px-5 py-3.5">Phone Number</th>
                    <th className="px-5 py-3.5">Escalation Reason</th>
                    <th className="px-5 py-3.5">Time Logged</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {isLoading && (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-zinc-400">
                        <Loader2 className="mx-auto h-6 w-6 animate-spin text-amber-400 mb-2" />
                        <p className="text-xs font-medium">Loading open escalations…</p>
                      </td>
                    </tr>
                  )}

                  {!isLoading && tickets.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-16 text-center">
                        <div className="flex flex-col items-center gap-2.5 text-zinc-400">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            <CheckCircle className="h-6 w-6" />
                          </div>
                          <p className="text-sm font-semibold text-zinc-200">
                            All Escalations Resolved
                          </p>
                          <p className="text-xs text-zinc-400 max-w-sm">
                            There are currently no active medical triage alerts. All patient queries are clear.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    tickets.map((ticket) => {
                      const patientName =
                        ticket.patient_name || ticket.caller_name || ticket.name || 'Valued Patient';
                      const phone =
                        ticket.patient_phone || ticket.caller_phone || ticket.phone || 'N/A';

                      return (
                        <tr
                          key={ticket.id}
                          className="group transition-colors hover:bg-zinc-900/60"
                        >
                          {/* Patient Name */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300">
                                <User className="h-4 w-4" />
                              </div>
                              <span className="font-semibold text-zinc-100">
                                {patientName}
                              </span>
                            </div>
                          </td>

                          {/* Phone Number */}
                          <td className="px-5 py-4 whitespace-nowrap">
                            {phone !== 'N/A' ? (
                              <a
                                href={`tel:${phone}`}
                                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-400 hover:text-emerald-300 hover:underline"
                              >
                                <Phone className="h-3 w-3" />
                                {phone}
                              </a>
                            ) : (
                              <span className="font-mono text-xs text-zinc-500">N/A</span>
                            )}
                          </td>

                          {/* Escalation Reason */}
                          <td className="px-5 py-4 max-w-xs">
                            <div className="flex items-start gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                              <span className="text-xs text-zinc-200 line-clamp-2 leading-relaxed">
                                {ticket.reason}
                              </span>
                            </div>
                            {ticket.treatment_name && (
                              <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-zinc-400">
                                <Sparkles className="h-3 w-3 text-emerald-400" />
                                {ticket.treatment_name}
                              </span>
                            )}
                          </td>

                          {/* Time */}
                          <td className="px-5 py-4 whitespace-nowrap text-xs text-zinc-400">
                            <div className="flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-zinc-500" />
                              <span>{formatTicketTime(ticket.created_at)}</span>
                            </div>
                          </td>

                          {/* Action Button */}
                          <td className="px-5 py-4 whitespace-nowrap text-right">
                            <button
                              onClick={() => handleMarkResolved(ticket.id)}
                              disabled={resolvingId === ticket.id}
                              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 transition-all hover:bg-emerald-500 hover:text-zinc-950 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {resolvingId === ticket.id ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>Resolving...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle className="h-3.5 w-3.5" />
                                  <span>Mark Resolved</span>
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* ── Footer ── */}
            <div className="flex items-center justify-between border-t border-zinc-800 px-6 py-3 bg-zinc-950 text-xs text-zinc-400">
              <span>
                All tickets timestamped in Eastern Time ({TIME_ZONE})
              </span>
              <Dialog.Close asChild>
                <button
                  onClick={onClose}
                  className="cursor-pointer rounded-xl px-4 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
                >
                  Close
                </button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
