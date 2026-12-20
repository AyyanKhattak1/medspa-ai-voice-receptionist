'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSupabaseRealtime } from '@/providers/SupabaseRealtimeProvider';
import { formatInTimeZone } from 'date-fns-tz';
import { parseISO } from 'date-fns';
import { getEffectiveStatus } from '@/lib/utils/formatDate';
import { cn } from '@/lib/utils';
import {
  TrendingUp,
  AlertTriangle,
  PhoneCall,
  CalendarCheck2,
  Activity,
  Sparkles,
  Zap,
  Info,
  CalendarOff,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { SimpleTooltip } from './ui/tooltip';
import AICallPerformance from './AICallPerformance';

import EscalationListModal from './EscalationListModal';

// ─── Types ────────────────────────────────────────────────────────────────────

interface RawAppointment {
  id: string;
  start_time?: string | null;
  appointment_time?: string | null;
  date?: string | null;
  status?: string | null;
  service_type?: string | null;
  [key: string]: any;
}

interface RawCallLog {
  id: string;
  created_at?: string | null;
  duration_sec?: number | null;
  duration_seconds?: number | null;
  outcome?: string | null;
  status?: string | null;
  needs_human_followup?: boolean | null;
  [key: string]: any;
}

export interface SpaKPIProps {
  totalBooked?: number;
  bookingRate?: number;
  totalCancelled?: number;
  totalRescheduled?: number;
  openEscalations?: number;
  callsHandled?: number;
}

// ─── Helper Normalizer ────────────────────────────────────────────────────────
const cleanStatus = (raw: string | null | undefined): string =>
  (raw || '').replace(/['"`]/g, '').trim().toLowerCase();

// ─── Main Advanced Stats KPI Component ────────────────────────────────────────

export default function KpiMetricsBar(props: SpaKPIProps) {
  const { supabase, escalationsVersion } = useSupabaseRealtime();

  const [appointments, setAppointments] = useState<RawAppointment[]>([]);
  const [callLogs, setCallLogs] = useState<RawCallLog[]>([]);
  const [escalationsTableCount, setEscalationsTableCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isEscalationsModalOpen, setIsEscalationsModalOpen] = useState(false);

  // ── Initial Data Fetch ─────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      const [apptRes, callRes, escRes] = await Promise.allSettled([
        supabase.from('appointments').select('*'),
        supabase.from('call_logs').select('*'),
        supabase
          .from('escalations')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'open'),
      ]);

      if (apptRes.status === 'fulfilled' && apptRes.value.data) {
        setAppointments(apptRes.value.data as RawAppointment[]);
      }
      if (callRes.status === 'fulfilled' && callRes.value.data) {
        setCallLogs(callRes.value.data as RawCallLog[]);
      }
      if (escRes.status === 'fulfilled' && typeof escRes.value.count === 'number') {
        setEscalationsTableCount(escRes.value.count);
      }
    } catch (err) {
      console.error('[KpiMetricsBar] fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchData();
  }, [fetchData, escalationsVersion]);

  // ── Realtime CDC Subscription ──────────────────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel('kpi-advanced-metrics-listener')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const r = payload.new as RawAppointment;
            setAppointments((prev) => [r, ...prev.filter((a) => a.id !== r.id)]);
          } else if (payload.eventType === 'UPDATE') {
            const r = payload.new as RawAppointment;
            setAppointments((prev) => prev.map((a) => (a.id === r.id ? r : a)));
          } else if (payload.eventType === 'DELETE') {
            const id = payload.old?.id;
            if (id) setAppointments((prev) => prev.filter((a) => a.id !== id));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'call_logs' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const r = payload.new as RawCallLog;
            setCallLogs((prev) => [r, ...prev.filter((c) => c.id !== r.id)]);
          } else if (payload.eventType === 'UPDATE') {
            const r = payload.new as RawCallLog;
            setCallLogs((prev) => prev.map((c) => (c.id === r.id ? r : c)));
          } else if (payload.eventType === 'DELETE') {
            const id = payload.old?.id;
            if (id) setCallLogs((prev) => prev.filter((c) => c.id !== id));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escalations' },
        async (payload: any) => {
          if (payload.eventType === 'UPDATE' && payload.new?.status === 'resolved') {
            setEscalationsTableCount((prev) => Math.max(0, prev - 1));
          }
          try {
            const { count } = await supabase
              .from('escalations')
              .select('id', { count: 'exact', head: true })
              .eq('status', 'open');
            if (typeof count === 'number') {
              setEscalationsTableCount(count);
            }
          } catch { }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  // ── Reactive Metric Calculations ───────────────────────────────────────────
  const metrics = useMemo(() => {
    // If props were explicitly passed in, prioritize them
    if (props.totalBooked !== undefined && props.bookingRate !== undefined) {
      return {
        totalBooked: props.totalBooked,
        totalCalls: props.callsHandled ?? 0,
        totalInteractions: Math.max(props.callsHandled ?? 0, props.totalBooked),
        rateNum: props.bookingRate,
        bookingRateStr: `${props.bookingRate.toFixed(1)}%`,
        totalCancelled: props.totalCancelled ?? 0,
        totalRescheduled: props.totalRescheduled ?? 0,
        openEscalations: props.openEscalations ?? 0,
      };
    }

    // Resolve today's date in Eastern Time — all filters use this string.
    // This naturally resets to 0 at midnight America/New_York.
    const todayNY = formatInTimeZone(new Date(), 'America/New_York', 'yyyy-MM-dd');

    /** Parse any raw timestamp string into a Date, returning null on failure. */
    const parseRaw = (raw: string | null | undefined): Date | null => {
      if (!raw) return null;
      try {
        // parseISO handles ISO strings; fall back to Date constructor for other formats.
        const d = typeof raw === 'string' ? parseISO(raw) : new Date(raw);
        return isNaN(d.getTime()) ? null : d;
      } catch {
        return null;
      }
    };

    /** Returns true iff the appointment was created today in America/New_York (ET). */
    const isCreatedToday = (app: RawAppointment): boolean => {
      // Prioritize created_at to capture when the booking was originated/logged
      const raw = app.created_at || app.date || app.start_time || app.appointment_time;
      const d = parseRaw(raw);
      if (!d) return false;
      return formatInTimeZone(d, 'America/New_York', 'yyyy-MM-dd') === todayNY;
    };

    /** Returns true iff the appointment's scheduled start_time/date falls on todayNY (ET). */
    const isScheduledToday = (app: RawAppointment): boolean => {
      const raw =
        app.start_time ||
        app.appointment_time ||
        app.date ||
        app.created_at;
      const d = parseRaw(raw);
      if (!d) return false;
      return formatInTimeZone(d, 'America/New_York', 'yyyy-MM-dd') === todayNY;
    };

    // ── Statuses that count as an "active booking" ──────────────────────────
    // Includes confirmed, completed, rescheduled, booked, scheduled.
    // Explicitly excludes cancelled and no-show.
    const BOOKED_STATUSES = new Set([
      'confirmed',
      'completed',
      'rescheduled',
      'booked',
      'scheduled',
    ]);

    // 1. Total Booked — all non-cancelled appointments created today (created_at::date = CURRENT_DATE in ET).
    // Bound to created_at so moving time slots or rescheduling to another day does NOT drop today's booking count.
    const totalBooked = appointments.filter((app) => {
      const status = cleanStatus(getEffectiveStatus(app)) || cleanStatus(app.status);
      return status !== 'cancelled' && BOOKED_STATUSES.has(status) && isCreatedToday(app);
    }).length;

    // 2. Total Cancelled today
    const totalCancelled = appointments.filter((app) => {
      const status = cleanStatus(getEffectiveStatus(app)) || cleanStatus(app.status);
      return status === 'cancelled' && (isCreatedToday(app) || isScheduledToday(app));
    }).length;

    // 3. Total Rescheduled today:
    // Tracks activity date (updated_at / rescheduled_at / created_at in ET), NOT scheduled start_time.
    // Moving an appointment to tomorrow or shifting time slots within the same day counts toward today's total reschedules.
    const todayRescheduledAppointments = appointments.filter((app) => {
      const status = cleanStatus(getEffectiveStatus(app)) || cleanStatus(app.status);
      if (status !== 'rescheduled') return false;

      // Activity date check: Check if updated_at, rescheduled_at, or created_at falls on todayNY (ET)
      const activityRaw = app.updated_at || app.rescheduled_at || app.created_at;
      if (!activityRaw) return true;

      const d = parseRaw(activityRaw);
      if (!d) return true;
      return formatInTimeZone(d, 'America/New_York', 'yyyy-MM-dd') === todayNY;
    });

    const totalRescheduled = todayRescheduledAppointments.length;

    // 4. Calls handled today (filter call_logs by created_at in ET)
    const todayCallLogs = callLogs.filter((log) => {
      const d = parseRaw(log.created_at);
      if (!d) return false;
      return formatInTimeZone(d, 'America/New_York', 'yyyy-MM-dd') === todayNY;
    });
    const callsHandled = todayCallLogs.length;

    // 5. Booking Rate — booked / max(calls, booked) × 100
    const totalInteractions = Math.max(callsHandled, totalBooked);
    let rate = 0;
    if (totalBooked > 0 && callsHandled === 0) {
      rate = 100;
    } else if (totalInteractions > 0) {
      rate = (totalBooked / totalInteractions) * 100;
    }
    const rateNum = Number(rate.toFixed(1));
    const bookingRateStr = `${rateNum.toFixed(1)}%`;

    // 6. Open Escalations
    const apptEscalated = appointments.filter(
      (a) => cleanStatus(getEffectiveStatus(a)) === 'escalated'
    ).length;

    const logEscalated = todayCallLogs.filter(
      (c) =>
        cleanStatus(c.outcome) === 'escalated' ||
        cleanStatus(c.status) === 'escalated' ||
        c.needs_human_followup === true
    ).length;

    const openEscalations = apptEscalated + logEscalated + escalationsTableCount;

    return {
      totalBooked,
      totalCalls: callsHandled,
      totalInteractions,
      rateNum,
      bookingRateStr,
      totalCancelled,
      totalRescheduled,
      openEscalations,
    };
  }, [appointments, callLogs, escalationsTableCount, props]);

  const kpis = [
    {
      label: 'TOTAL BOOKED',
      value: `${metrics.totalBooked}`,
      subtext: "Today's active bookings",
      status: 'up' as const,
      badge: 'Active Bookings',
      tooltip: 'Confirmed and active appointments scheduled for today (Eastern Time)',
      icon: <CalendarCheck2 className="h-4 w-4 text-emerald-400" />,
      badgeClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
      isClickable: false,
    },
    {
      label: 'BOOKING RATE',
      value: metrics.bookingRateStr,
      subtext: `${metrics.totalBooked} booked / ${metrics.totalInteractions} interactions`,
      status: 'up' as const,
      badge: 'Conversion',
      tooltip: 'Percentage of voice interactions converted to booked appointments',
      icon: <TrendingUp className="h-4 w-4 text-emerald-400" />,
      badgeClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
      isClickable: false,
    },
    {
      label: 'CANCELLATIONS',
      value: `${metrics.totalCancelled}`,
      subtext: "Today's cancelled bookings",
      status: metrics.totalCancelled === 0 ? ('up' as const) : ('down' as const),
      badge: metrics.totalCancelled === 0 ? 'Zero Drop' : `${metrics.totalCancelled} Cancelled`,
      tooltip: 'Appointments marked as cancelled for today',
      icon: <CalendarOff className="h-4 w-4 text-rose-400" />,
      badgeClass:
        metrics.totalCancelled === 0
          ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
          : 'text-rose-400 bg-rose-500/10 border-rose-500/20',
      isClickable: false,
    },
    {
      label: 'RESCHEDULED',
      value: `${metrics.totalRescheduled}`,
      subtext: 'Shifted appointments',
      status: 'up' as const,
      badge: 'Rescheduled',
      tooltip: 'Appointments rescheduled to another date or time slot',
      icon: <RefreshCw className="h-4 w-4 text-purple-400" />,
      badgeClass: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
      isClickable: false,
    },
    {
      label: 'OPEN ESCALATIONS',
      value: `${metrics.openEscalations}`,
      subtext:
        metrics.openEscalations === 0
          ? 'No unresolved tickets (Click to view)'
          : 'Click to triage tickets',
      status: metrics.openEscalations === 0 ? ('up' as const) : ('down' as const),
      badge: metrics.openEscalations === 0 ? 'Clear ✓' : 'Needs Action',
      tooltip:
        metrics.openEscalations === 0
          ? 'Click to open Escalation Modal — all medical and triage tickets are resolved'
          : 'Click to open Escalation Modal and resolve patient triage tickets',
      icon: <AlertTriangle className={cn("h-4 w-4", metrics.openEscalations === 0 ? "text-emerald-400" : "text-amber-400 animate-pulse")} />,
      badgeClass:
        metrics.openEscalations === 0
          ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
          : 'text-amber-400 bg-amber-500/10 border-amber-500/20 shadow-[0_0_8px_rgba(251,191,36,0.2)]',
      isClickable: true,
      onClick: () => setIsEscalationsModalOpen(true),
    },
    {
      label: 'CALLS HANDLED',
      value: `${metrics.totalCalls}`,
      subtext: 'Voice interactions logged by Ava',
      status: 'up' as const,
      badge: 'Ava Voice AI',
      tooltip: 'Total inbound and outbound calls processed by Ava Voice AI engine today',
      icon: <PhoneCall className="h-4 w-4 text-emerald-400" />,
      badgeClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
      isClickable: false,
    },
  ];

  return (
    <section className="w-full font-sans text-zinc-100 py-1">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── Main Section: Call Volume Trend Chart (lg:col-span-2) ── */}
        <AICallPerformance callLogs={callLogs} isLoading={isLoading} />

        {/* ── Right Section: Primary Target ── */}
        <div className="flex flex-col gap-4">
          <div className="p-6 rounded-3xl h-full bg-gradient-to-b from-zinc-900 to-zinc-950 border border-zinc-800 flex flex-col justify-between shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" />
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">
                    PRIMARY TARGET
                  </p>
                </div>
                <SimpleTooltip content="Target benchmark for AI front-desk call conversion (85%)" side="top">
                  <span className="cursor-help text-[10px] font-semibold text-zinc-400 hover:text-zinc-200">
                    Target: 85%
                  </span>
                </SimpleTooltip>
              </div>
              <h4 className="text-xl font-bold tracking-tight text-zinc-100">
                Front Desk Booking Rate
              </h4>
              <p className="text-xs text-zinc-400 mt-1">
                Automated call-to-appointment conversion benchmark
              </p>
            </div>

            <div className="mt-6">
              <div className="flex justify-between items-end mb-2">
                <span className="text-4xl font-extrabold tracking-tighter text-zinc-100">
                  {isLoading ? '…' : `${metrics.rateNum}%`}
                </span>
                <span className="text-xs font-medium text-zinc-400 mb-1">
                  Target: 85%
                </span>
              </div>
              <div className="w-full h-2.5 bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-zinc-700/50">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-700 shadow-[0_0_10px_rgba(52,211,153,0.5)]"
                  style={{ width: `${Math.min(Math.max(metrics.rateNum, 5), 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── KPI Cards Row (6 Cards Responsive Grid) ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 pt-6">
        {kpis.map((kpi) => {
          if (kpi.isClickable) {
            return (
              <button
                key={kpi.label}
                id="open-escalations-kpi-btn"
                type="button"
                onClick={kpi.onClick}
                className="cursor-pointer p-4 sm:p-5 rounded-2xl border bg-zinc-900/60 border-zinc-800/80 transition-all duration-200 hover:border-amber-500/50 hover:bg-zinc-900/90 hover:shadow-lg hover:shadow-amber-950/20 active:scale-[0.98] shadow-md flex flex-col justify-between text-left group"
              >
                <div className="flex justify-between items-start mb-3 gap-1 w-full">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <SimpleTooltip content={kpi.tooltip} side="top">
                      <span className="cursor-pointer inline-flex items-center gap-1.5">
                        {kpi.icon}
                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider truncate group-hover:text-amber-300 transition-colors">
                          {kpi.label}
                        </span>
                      </span>
                    </SimpleTooltip>
                  </div>
                  <SimpleTooltip content={kpi.tooltip} side="top">
                    <span className={cn(
                      "cursor-pointer text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-transform group-hover:scale-105 shrink-0 whitespace-nowrap",
                      kpi.badgeClass
                    )}>
                      {kpi.badge}
                    </span>
                  </SimpleTooltip>
                </div>

                <div className="w-full">
                  <p className="text-xl sm:text-2xl font-black text-zinc-100 tracking-tight mb-1 group-hover:text-amber-400 transition-colors">
                    {isLoading ? '…' : kpi.value}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate group-hover:text-zinc-300 transition-colors">
                    {kpi.subtext}
                  </p>
                </div>
              </button>
            );
          }

          return (
            <div
              key={kpi.label}
              className="p-4 sm:p-5 rounded-2xl border bg-zinc-900/60 border-zinc-800/80 transition-all duration-200 hover:border-zinc-700 hover:bg-zinc-900/80 shadow-md flex flex-col justify-between"
            >
              <div className="flex justify-between items-start mb-3 gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <SimpleTooltip content={kpi.tooltip} side="top">
                    <span className="cursor-help inline-flex items-center gap-1.5">
                      {kpi.icon}
                      <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider truncate">
                        {kpi.label}
                      </span>
                    </span>
                  </SimpleTooltip>
                </div>
                <SimpleTooltip content={kpi.tooltip} side="top">
                  <span className={cn(
                    "cursor-help text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-transform hover:scale-105 shrink-0 whitespace-nowrap",
                    kpi.badgeClass
                  )}>
                    {kpi.badge}
                  </span>
                </SimpleTooltip>
              </div>

              <div>
                <p className="text-xl sm:text-2xl font-black text-zinc-100 tracking-tight mb-1">
                  {isLoading ? '…' : kpi.value}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  {kpi.subtext}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Radix Dialog: Escalations Table Modal ── */}
      <EscalationListModal
        isOpen={isEscalationsModalOpen}
        onClose={() => setIsEscalationsModalOpen(false)}
        onResolved={() => {
          setEscalationsTableCount((prev) => Math.max(0, prev - 1));
        }}
      />
    </section>
  );
}

// Named export compatibility
export { KpiMetricsBar as SpaAdvancedKPIs, AICallPerformance };

