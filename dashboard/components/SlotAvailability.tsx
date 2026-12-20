'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Sparkles,
  User,
  CheckCircle2,
  CalendarClock,
  Building2,
  Layers,
} from 'lucide-react';
import { Appointment } from './AppointmentsTable';
import { formatInTimeZone } from 'date-fns-tz';
import { TIME_ZONE, getEffectiveStatus } from '@/lib/utils/formatDate';

export interface RoomConfig {
  id: string;
  name: string;
  provider: string;
  title: string;
  specialty: string;
  color: 'emerald' | 'purple' | 'amber';
}

export const SPA_ROOMS: RoomConfig[] = [
  {
    id: 'room-1',
    name: 'Room 1',
    provider: 'Dr. Sarah Chen',
    title: 'MD, Medical Director',
    specialty: 'Injectables & Aesthetics',
    color: 'emerald',
  },
  {
    id: 'room-2',
    name: 'Room 2',
    provider: 'Emma Watson, RN',
    title: 'Aesthetic Nurse',
    specialty: 'Laser & Body Contouring',
    color: 'purple',
  },
  {
    id: 'room-3',
    name: 'Room 3',
    provider: 'Jessica Miller, LE',
    title: 'Lead Aesthetician',
    specialty: 'Facials & Skin Therapy',
    color: 'amber',
  },
];

export interface ScheduleSlot {
  id: string;
  hour: number; // 9 to 17
  minute: number; // 0 or 30
  label: string; // "9:00 AM"
  endLabel: string; // "9:30 AM"
  startISO: string;
  endISO: string;
  room: RoomConfig;
  appointment: Partial<Appointment> | null;
}

export interface SlotAvailabilityProps {
  appointments?: Partial<Appointment>[];
  onSelectSlot?: (slot: ScheduleSlot) => void;
}

const START_HOUR = 9; // 9:00 AM
const END_HOUR = 18; // 6:00 PM

export default function SlotAvailability({
  appointments = [],
  onSelectSlot,
}: SlotAvailabilityProps) {
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<string>('all'); // 'all' | 'room-1' | 'room-2' | 'room-3'

  // Generate 30-minute interval slots across all rooms from 9 AM to 6 PM in Eastern Time
  const allSlots: ScheduleSlot[] = useMemo(() => {
    const todayNY = formatInTimeZone(new Date(), TIME_ZONE, 'yyyy-MM-dd');
    const result: ScheduleSlot[] = [];

    // Helper to format hour & minute
    const formatTimeLabel = (h: number, m: number) => {
      const period = h >= 12 ? 'PM' : 'AM';
      const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
      const displayM = m === 0 ? '00' : String(m).padStart(2, '0');
      return `${displayH}:${displayM} ${period}`;
    };

    // Statuses that occupy a visible slot in Today's Schedule.
    // completed, cancelled, and no-show immediately free the slot so it renders
    // as open again — matching what the user sees after updating an appointment.
    const SLOT_OCCUPYING_STATUSES = new Set(['confirmed', 'rescheduled', 'booked', 'scheduled']);

    const validTodayAppts = (appointments || []).filter((appt) => {
      if (!appt) return false;
      const status = getEffectiveStatus(appt);

      // Only confirmed / rescheduled bookings hold a slot — everything else clears it.
      if (!SLOT_OCCUPYING_STATUSES.has(status)) return false;

      const rawTime =
        appt.start_time ||
        appt.appointment_time ||
        appt.date ||
        appt.created_at;

      if (!rawTime) return false;

      try {
        const apptDateNY = formatInTimeZone(new Date(rawTime), TIME_ZONE, 'yyyy-MM-dd');
        return apptDateNY === todayNY;
      } catch {
        return false;
      }
    });

    // Track matched appointment references to prevent duplicate slot assignments
    const matchedAppts = new Set<Partial<Appointment>>();

    for (let h = START_HOUR; h < END_HOUR; h++) {
      for (const m of [0, 30]) {
        const nextH = m === 30 ? h + 1 : h;
        const nextM = m === 30 ? 0 : 30;

        const startLabel = formatTimeLabel(h, m);
        const endLabel = formatTimeLabel(nextH, nextM);
        const startISO = `${todayNY}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
        const endISO = `${todayNY}T${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}:00`;

        // Find candidate appointments for this 30-minute interval
        const windowCandidates = validTodayAppts.filter((appt) => {
          if (matchedAppts.has(appt)) return false;

          const rawTime =
            appt.start_time ||
            appt.appointment_time ||
            appt.date ||
            appt.created_at;

          if (!rawTime) return false;

          try {
            const d = new Date(rawTime);
            if (isNaN(d.getTime())) return false;
            const apptH = parseInt(formatInTimeZone(d, TIME_ZONE, 'H'), 10);
            const apptM = parseInt(formatInTimeZone(d, TIME_ZONE, 'm'), 10);

            const matchesH = apptH === h;
            const matchesM = m === 0 ? apptM < 30 : apptM >= 30;
            return matchesH && matchesM;
          } catch {
            return false;
          }
        });

        // Track assigned appointments per room for this 30-min window
        const assignedInWindow = new Map<string, Partial<Appointment>>();

        // Pass 1: Explicit Room / Provider matching
        windowCandidates.forEach((appt) => {
          if (matchedAppts.has(appt)) return;

          const roomField = (
            appt.room ||
            appt.room_id ||
            appt.room_number ||
            ''
          ).toString().toLowerCase();

          const provField = (
            appt.provider ||
            appt.provider_name ||
            ''
          ).toString().toLowerCase();

          for (const room of SPA_ROOMS) {
            if (assignedInWindow.has(room.id)) continue;

            const matchesRoom =
              roomField.includes(room.id) ||
              roomField.includes(room.name.toLowerCase());

            const matchesProvider =
              provField.includes(room.provider.toLowerCase()) ||
              (room.id === 'room-1' && (provField.includes('sarah') || provField.includes('chen'))) ||
              (room.id === 'room-2' && (provField.includes('emma') || provField.includes('watson'))) ||
              (room.id === 'room-3' && (provField.includes('jessica') || provField.includes('miller')));

            if (matchesRoom || matchesProvider) {
              assignedInWindow.set(room.id, appt);
              matchedAppts.add(appt);
              break;
            }
          }
        });

        // Pass 2: Default Fallback -> If incoming appointment has no room assigned, default to Room 1 (or next available room)
        windowCandidates.forEach((appt) => {
          if (matchedAppts.has(appt)) return;

          // Default priority: Room 1 -> Room 2 -> Room 3
          for (const room of SPA_ROOMS) {
            if (!assignedInWindow.has(room.id)) {
              assignedInWindow.set(room.id, appt);
              matchedAppts.add(appt);
              break;
            }
          }
        });

        // Build schedule slots for all 3 rooms
        SPA_ROOMS.forEach((room) => {
          result.push({
            id: `${room.id}-${h}-${m}`,
            hour: h,
            minute: m,
            label: startLabel,
            endLabel: endLabel,
            startISO,
            endISO,
            room,
            appointment: assignedInWindow.get(room.id) || null,
          });
        });
      }
    }

    return result;
  }, [appointments]);

  // Capacity calculations across all rooms
  const totalCapacity = allSlots.length; // 54 slots (9 hrs * 2 intervals * 3 rooms)
  const bookedCount = allSlots.filter((s) => s.appointment !== null).length;
  const openCount = totalCapacity - bookedCount;
  const capacityPct = totalCapacity > 0 ? Math.round((openCount / totalCapacity) * 100) : 100;

  // Filter slots based on active room filter tab
  const displayedSlots = useMemo(() => {
    if (selectedRoomFilter === 'all') {
      return allSlots;
    }
    return allSlots.filter((s) => s.room.id === selectedRoomFilter);
  }, [allSlots, selectedRoomFilter]);

  // Group displayed slots by 30-min time interval
  const timeGroups = useMemo(() => {
    const groups: { timeLabel: string; endLabel: string; slots: ScheduleSlot[] }[] = [];
    const map = new Map<string, ScheduleSlot[]>();

    displayedSlots.forEach((slot) => {
      const key = `${slot.label} - ${slot.endLabel}`;
      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key)!.push(slot);
    });

    map.forEach((slots) => {
      groups.push({
        timeLabel: slots[0].label,
        endLabel: slots[0].endLabel,
        slots,
      });
    });

    return groups;
  }, [displayedSlots]);

  const getRoomBadgeColor = (color: RoomConfig['color']) => {
    switch (color) {
      case 'emerald':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'purple':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
      case 'amber':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      default:
        return 'bg-zinc-800 text-zinc-300 border-zinc-700';
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Dynamic Concurrent Capacity Header Banner ── */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-zinc-100">
                  {openCount} Open Slots Available
                </span>
                <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                  {capacityPct}% Capacity
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Total Capacity: {totalCapacity} slots ({SPA_ROOMS.length} active rooms • 30-min intervals)
              </p>
            </div>
          </div>

          {/* Mini Stats */}
          <div className="flex items-center gap-2 self-start sm:self-auto text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              {bookedCount} Booked
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1 text-zinc-300">
              {openCount} Open
            </span>
          </div>
        </div>

        {/* Capacity Progress Bar */}
        <div className="w-full bg-zinc-900 rounded-full h-1.5 overflow-hidden border border-zinc-800/80">
          <div
            className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500 shadow-[0_0_8px_rgba(52,211,153,0.5)]"
            style={{ width: `${Math.min(100, Math.max(5, (bookedCount / totalCapacity) * 100))}%` }}
          />
        </div>

        {/* ── Room & Practitioner Filter Tabs ── */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5">
          <button
            onClick={() => setSelectedRoomFilter('all')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
              selectedRoomFilter === 'all'
                ? 'bg-zinc-800 text-white border border-zinc-700 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/80'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            All Rooms ({allSlots.filter((s) => s.appointment === null).length} Open)
          </button>

          {SPA_ROOMS.map((room) => {
            const roomOpen = allSlots.filter((s) => s.room.id === room.id && s.appointment === null).length;
            const isSelected = selectedRoomFilter === room.id;

            return (
              <button
                key={room.id}
                onClick={() => setSelectedRoomFilter(room.id)}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  isSelected
                    ? room.color === 'emerald'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                      : room.color === 'purple'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-[0_0_10px_rgba(168,85,247,0.2)]'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-[0_0_10px_rgba(245,158,11,0.2)]'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/80'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    room.color === 'emerald'
                      ? 'bg-emerald-400'
                      : room.color === 'purple'
                      ? 'bg-purple-400'
                      : 'bg-amber-400'
                  }`}
                />
                <span>{room.name}</span>
                <span className="text-[10px] opacity-75 font-normal">({room.provider})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 30-Minute Interval Schedule Grid ── */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {timeGroups.map((group) => (
            <motion.div
              key={`time-group-${group.timeLabel}`}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-3 shadow-sm hover:border-zinc-700/80 transition-colors"
            >
              {/* Time Group Header */}
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-900 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-zinc-200">
                  <Clock className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{group.timeLabel}</span>
                  <span className="text-zinc-500 font-normal text-[11px]">
                    to {group.endLabel}
                  </span>
                </div>
                <span className="text-[10px] text-zinc-500 font-medium">
                  {group.slots.filter((s) => s.appointment !== null).length} / {group.slots.length} Booked
                </span>
              </div>

              {/* Concurrent Room Slots */}
              <div className={`grid gap-2 ${group.slots.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
                {group.slots.map((slot) => {
                  const isBooked = !!slot.appointment;
                  const appt = slot.appointment;
                  const effectiveStatus = getEffectiveStatus(appt);
                  const isRescheduled = effectiveStatus === 'rescheduled';

                  // Graceful UI Rendering: Fallbacks for minimal payloads (even with only start_time and patient_name)
                  const clientName =
                    appt?.patient_name ||
                    appt?.client_name ||
                    appt?.customer_name ||
                    appt?.name ||
                    'Valued Patient';

                  const serviceType =
                    appt?.service_type ||
                    appt?.service ||
                    appt?.treatment ||
                    slot.room.specialty ||
                    'General Consultation';

                  return (
                    <div
                      key={slot.id}
                      onClick={() => onSelectSlot?.(slot)}
                      className={`group relative flex flex-col overflow-hidden rounded-xl border transition-all duration-200 cursor-pointer ${
                        isBooked
                          ? isRescheduled
                            ? 'border-purple-500/40 bg-purple-950/20 shadow-[0_0_12px_rgba(168,85,247,0.12)] hover:border-purple-500/60'
                            : 'border-emerald-500/40 bg-emerald-950/20 shadow-[0_0_12px_rgba(16,185,129,0.12)] hover:border-emerald-500/60'
                          : 'border-dashed border-zinc-800/80 bg-zinc-900/40 hover:border-emerald-500/40 hover:bg-zinc-900/80'
                      }`}
                    >
                      {/* ── Room Header Strip ── */}
                      <div
                        className={`flex items-center justify-between gap-1.5 px-3 py-1.5 border-b ${
                          slot.room.color === 'emerald'
                            ? 'border-emerald-900/60 bg-emerald-950/30'
                            : slot.room.color === 'purple'
                            ? 'border-purple-900/60 bg-purple-950/30'
                            : 'border-amber-900/60 bg-amber-950/30'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold leading-none ${
                            slot.room.color === 'emerald'
                              ? 'text-emerald-400'
                              : slot.room.color === 'purple'
                              ? 'text-purple-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {slot.room.name}
                        </span>
                        <span className="truncate text-[10px] text-zinc-500 font-medium min-w-0">
                          {slot.room.provider}
                        </span>
                      </div>

                      {/* ── Card Body ── */}
                      <div className="flex flex-col gap-1.5 p-2.5">
                        {isBooked && appt ? (
                          <>
                            {/* Client name row */}
                            <div className="flex items-center gap-1.5 min-w-0">
                              <User className="h-3 w-3 text-zinc-400 shrink-0" />
                              <p className="truncate text-xs font-bold text-zinc-100 leading-tight">
                                {clientName}
                              </p>
                            </div>

                            {/* Service + Status pill row */}
                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                              <p className="truncate text-[11px] font-medium text-zinc-400 leading-tight min-w-0">
                                {serviceType}
                              </p>
                              <span
                                className={`shrink-0 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide border ${
                                  isRescheduled
                                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                                }`}
                              >
                                {isRescheduled ? (
                                  <CalendarClock className="h-2 w-2" />
                                ) : (
                                  <CheckCircle2 className="h-2 w-2" />
                                )}
                                {isRescheduled ? 'Reschedule' : 'Confirmed'}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="py-1.5 text-center">
                            <span className="flex items-center justify-center gap-1 text-[11px] font-medium text-zinc-500 group-hover:text-emerald-400 transition-colors">
                              <Sparkles className="h-2.5 w-2.5" />
                              Book 30-min Slot
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// Named export compatibility
export { SlotAvailability as TodaysSchedule };
