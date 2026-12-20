'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  useSupabaseRealtime,
  useRealtimeTableSubscription,
  TableEventPayload,
} from '@/providers/SupabaseRealtimeProvider';
import { Appointment } from './AppointmentsTable';
import SlotAvailability, { ScheduleSlot } from './SlotAvailability';
import { formatInTimeZone } from 'date-fns-tz';
import { TIME_ZONE } from '@/lib/utils/formatDate';
import { CalendarDays, RefreshCw, Sparkles, Activity } from 'lucide-react';

function dateHeadingNY() {
  try {
    return formatInTimeZone(new Date(), TIME_ZONE, 'EEEE, MMM d, yyyy');
  } catch {
    return new Date().toLocaleDateString('en-US');
  }
}

export default function LiveCalendarView() {
  const { supabase } = useSupabaseRealtime();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<ScheduleSlot | null>(null);

  // ── Fetch Today's Appointments (America/New_York) ─────────────────────────
  const fetchToday = useCallback(async () => {
    setIsLoading(true);
    try {
      const todayNY = formatInTimeZone(new Date(), TIME_ZONE, 'yyyy-MM-dd');

      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .order('created_at', { ascending: true });

      const appointmentsList = data || (await supabase.from('appointments').select('*')).data || [];

      if (appointmentsList && appointmentsList.length > 0) {
        const todayAppts = (appointmentsList as Appointment[]).filter((apt) => {
          const rawTime = apt.start_time || apt.appointment_time || apt.date || apt.created_at;
          if (!rawTime) return false;
          try {
            const aptDateNY = formatInTimeZone(new Date(rawTime), TIME_ZONE, 'yyyy-MM-dd');
            return aptDateNY === todayNY;
          } catch {
            return false;
          }
        });

        setAppointments(todayAppts);
      } else {
        setAppointments([]);
      }
    } catch (err) {
      console.error('Failed to fetch calendar appointments:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchToday();
  }, [fetchToday]);

  // ── Realtime CDC Subscription for n8n / Vapi live updates ───────────────────
  useRealtimeTableSubscription<Appointment>(
    'appointments',
    useCallback((payload: TableEventPayload<Appointment>) => {
      const todayNY = formatInTimeZone(new Date(), TIME_ZONE, 'yyyy-MM-dd');

      if (payload.eventType === 'INSERT') {
        const newAppt = payload.new as Appointment;
        const rawTime = newAppt.start_time || newAppt.appointment_time || newAppt.date || newAppt.created_at;
        if (rawTime) {
          const apptNY = formatInTimeZone(new Date(rawTime), TIME_ZONE, 'yyyy-MM-dd');
          if (apptNY === todayNY) {
            setAppointments((prev) => {
              const exists = prev.some((a) => a.id === newAppt.id);
              if (exists) return prev.map((a) => (a.id === newAppt.id ? newAppt : a));
              return [...prev, newAppt].sort(
                (a, b) => {
                  const tA = new Date(a.start_time || a.appointment_time || a.date || a.created_at || 0).getTime();
                  const tB = new Date(b.start_time || b.appointment_time || b.date || b.created_at || 0).getTime();
                  return tA - tB;
                }
              );
            });
          }
        }
      } else if (payload.eventType === 'UPDATE') {
        const updated = payload.new as Appointment;
        const rawTime = updated.start_time || updated.appointment_time || updated.date || updated.created_at;
        if (rawTime) {
          const apptNY = formatInTimeZone(new Date(rawTime), TIME_ZONE, 'yyyy-MM-dd');
          const inToday = apptNY === todayNY;

          setAppointments((prev) => {
            if (!inToday) {
              return prev.filter((a) => a.id !== updated.id);
            }
            const exists = prev.some((a) => a.id === updated.id);
            if (exists) {
              return prev
                .map((a) => (a.id === updated.id ? updated : a))
                .sort((a, b) => {
                  const tA = new Date(a.start_time || a.appointment_time || a.date || a.created_at || 0).getTime();
                  const tB = new Date(b.start_time || b.appointment_time || b.date || b.created_at || 0).getTime();
                  return tA - tB;
                });
            }
            return [...prev, updated].sort((a, b) => {
              const tA = new Date(a.start_time || a.appointment_time || a.date || a.created_at || 0).getTime();
              const tB = new Date(b.start_time || b.appointment_time || b.date || b.created_at || 0).getTime();
              return tA - tB;
            });
          });
        }
      } else if (payload.eventType === 'DELETE') {
        const deleted = payload.old as Partial<Appointment>;
        if (deleted?.id) {
          setAppointments((prev) => prev.filter((a) => a.id !== deleted.id));
        }
      }
    }, [])
  );

  return (
    <div className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-900/80 backdrop-blur-md shadow-xl overflow-hidden">
      {/* ── Header ── */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-4 bg-zinc-900/90">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20">
            <CalendarDays className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              Today&apos;s Schedule
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/25">
                <Activity className="h-2.5 w-2.5 animate-pulse" /> Live
              </span>
            </h2>
            <p className="text-xs font-medium text-zinc-400">{dateHeadingNY()}</p>
          </div>
        </div>

        <button
          onClick={fetchToday}
          className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition-all duration-200 hover:bg-zinc-800 hover:text-zinc-200 hover:scale-105 active:scale-95"
          title="Refresh Schedule"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* ── Main Schedule Content ── */}
      <div className="p-4 sm:p-5 overflow-y-auto" style={{ maxHeight: '600px' }}>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-zinc-400 gap-3">
            <RefreshCw className="h-6 w-6 animate-spin text-emerald-400" />
            <span className="text-xs font-medium text-zinc-300">Syncing live availability…</span>
          </div>
        ) : (
          <SlotAvailability
            appointments={appointments}
            onSelectSlot={(slot) => setSelectedSlot(slot)}
          />
        )}
      </div>

      {/* ── Footer ── */}
      <div className="border-t border-zinc-800/80 bg-zinc-950/40 px-5 py-3 text-xs text-zinc-400 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          Eastern Time ({TIME_ZONE})
        </span>
        <span className="text-zinc-400 font-medium">9:00 AM – 6:00 PM</span>
      </div>
    </div>
  );
}

export { LiveCalendarView as TodaysSchedule };

