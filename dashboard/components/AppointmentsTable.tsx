'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSupabaseRealtime } from '@/providers/SupabaseRealtimeProvider';
import { formatAppointmentTime, TIME_ZONE, getEffectiveStatus } from '@/lib/utils/formatDate';
import { formatInTimeZone } from 'date-fns-tz';
import {
  Phone,
  PhoneCall,
  X,
  CalendarDays,
  Clock,
  Search,
  Loader2,
  CalendarOff,
  User,
  Edit2,
  Check,
  AlertCircle,
  Trash2,
  PencilLine,
  BanIcon,
  MessageSquare,
  PhoneOutgoing,
  Send,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { SimpleTooltip } from './ui/tooltip';
import CallDetailsDrawer from './CallDetailsDrawer';
import SendSmsModal from './SendSmsModal';
import { useN8nWebhooks } from '@/lib/hooks/useN8nWebhooks';
import ToastContainer from './ToastContainer';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AppointmentStatus =
  | 'confirmed'
  | 'completed'
  | 'no-show'
  | 'cancelled'
  | 'booked'
  | 'rescheduled'
  | string;

export interface Appointment {
  id: string;
  client_name?: string;
  customer_name?: string;
  patient_name?: string;
  name?: string;
  phone?: string;
  client_phone?: string;
  caller_phone?: string;
  patient_phone?: string;
  caller_number?: string;
  service_type?: string;
  service?: string;
  provider?: string | null;
  start_time?: string;
  appointment_time?: string;
  date?: string;
  created_at?: string;
  end_time?: string | null;
  status: AppointmentStatus;
  cancellation_reason?: string | null;
  call_log_id?: string | null;
  call_id?: string | null;
  [key: string]: any;
}

export type StatusFilter = 'all' | 'confirmed' | 'completed' | 'no-show' | 'cancelled' | 'rescheduled';

// ─── Status Normalizer ─────────────────────────────────────────────────────────
// Strips leading/trailing quotes and whitespace then lowercases, so values like
// `'confirmed'` or `"Booked "` stored in the DB are matched correctly.
const cleanStatus = (raw: string | null | undefined): string => {
  const s = (raw || '').replace(/['"`]/g, '').trim().toLowerCase();
  if (s === 'no_show' || s === 'noshow') return 'no-show';
  return s;
};

// ─── Status Badge & Dropdown Config ───────────────────────────────────────────

type StatusConfig = {
  dot: string;      // dot bg color
  pill: string;     // pill bg + border
  text: string;     // text color
  glow: string;     // drop-shadow glow
  label: string;
};

export const STATUS_OPTIONS: {
  value: string;
  label: string;
  dot: string;
  pill: string;
  text: string;
  glow: string;
}[] = [
  {
    value: 'confirmed',
    label: 'Confirmed',
    dot: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]',
    pill: 'bg-emerald-500/10 border border-emerald-500/30 hover:border-emerald-500/50 hover:bg-emerald-500/20',
    text: 'text-emerald-400',
    glow: 'shadow-[0_0_10px_rgba(52,211,153,0.12)]',
  },
  {
    value: 'completed',
    label: 'Completed',
    dot: 'bg-zinc-400 shadow-[0_0_6px_rgba(161,161,170,0.8)]',
    pill: 'bg-zinc-500/10 border border-zinc-500/30 hover:border-zinc-500/50 hover:bg-zinc-500/20',
    text: 'text-zinc-300',
    glow: 'shadow-[0_0_10px_rgba(161,161,170,0.10)]',
  },
  {
    value: 'rescheduled',
    label: 'Rescheduled',
    dot: 'bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.9)]',
    pill: 'bg-purple-500/10 border border-purple-500/30 hover:border-purple-500/50 hover:bg-purple-500/20',
    text: 'text-purple-400',
    glow: 'shadow-[0_0_10px_rgba(192,132,252,0.12)]',
  },
  {
    value: 'no-show',
    label: 'No-Show',
    dot: 'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.9)]',
    pill: 'bg-rose-500/10 border border-rose-500/30 hover:border-rose-500/50 hover:bg-rose-500/20',
    text: 'text-rose-400',
    glow: 'shadow-[0_0_10px_rgba(251,113,133,0.12)]',
  },
  {
    value: 'cancelled',
    label: 'Cancelled',
    dot: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]',
    pill: 'bg-amber-500/10 border border-amber-500/30 hover:border-amber-500/50 hover:bg-amber-500/20',
    text: 'text-amber-400',
    glow: 'shadow-[0_0_10px_rgba(251,191,36,0.12)]',
  },
];

const STATUS_CONFIG: Record<string, StatusConfig> = {
  confirmed: {
    dot:   'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]',
    pill:  'bg-emerald-500/10 border border-emerald-500/30 hover:border-emerald-500/50 hover:bg-emerald-500/20',
    text:  'text-emerald-400',
    glow:  'shadow-[0_0_10px_rgba(52,211,153,0.12)]',
    label: 'Confirmed',
  },
  completed: {
    dot:   'bg-zinc-400 shadow-[0_0_6px_rgba(161,161,170,0.8)]',
    pill:  'bg-zinc-500/10 border border-zinc-500/30 hover:border-zinc-500/50 hover:bg-zinc-500/20',
    text:  'text-zinc-300',
    glow:  'shadow-[0_0_10px_rgba(161,161,170,0.10)]',
    label: 'Completed',
  },
  rescheduled: {
    dot:   'bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.9)]',
    pill:  'bg-purple-500/10 border border-purple-500/30 hover:border-purple-500/50 hover:bg-purple-500/20',
    text:  'text-purple-400',
    glow:  'shadow-[0_0_10px_rgba(192,132,252,0.12)]',
    label: 'Rescheduled',
  },
  'no-show': {
    dot:   'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.9)]',
    pill:  'bg-rose-500/10 border border-rose-500/30 hover:border-rose-500/50 hover:bg-rose-500/20',
    text:  'text-rose-400',
    glow:  'shadow-[0_0_10px_rgba(251,113,133,0.12)]',
    label: 'No-Show',
  },
  cancelled: {
    dot:   'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]',
    pill:  'bg-amber-500/10 border border-amber-500/30 hover:border-amber-500/50 hover:bg-amber-500/20',
    text:  'text-amber-400',
    glow:  'shadow-[0_0_10px_rgba(251,191,36,0.12)]',
    label: 'Cancelled',
  },
  // Legacy / fallback mappings
  booked: {
    dot:   'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]',
    pill:  'bg-emerald-500/10 border border-emerald-500/30 hover:border-emerald-500/50 hover:bg-emerald-500/20',
    text:  'text-emerald-400',
    glow:  'shadow-[0_0_10px_rgba(52,211,153,0.12)]',
    label: 'Confirmed',
  },
  scheduled: {
    dot:   'bg-violet-400 shadow-[0_0_6px_rgba(167,139,250,0.9)]',
    pill:  'bg-violet-500/10 border border-violet-500/25',
    text:  'text-violet-400',
    glow:  'shadow-[0_0_10px_rgba(167,139,250,0.12)]',
    label: 'Scheduled',
  },
  escalated: {
    dot:   'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)] animate-pulse',
    pill:  'bg-amber-500/10 border border-amber-500/25',
    text:  'text-amber-400',
    glow:  'shadow-[0_0_10px_rgba(251,191,36,0.15)]',
    label: 'Escalated',
  },
  pending: {
    dot:   'bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.9)]',
    pill:  'bg-sky-500/10 border border-sky-500/25',
    text:  'text-sky-400',
    glow:  'shadow-[0_0_10px_rgba(56,189,248,0.12)]',
    label: 'Pending',
  },
};

const FALLBACK_CONFIG: StatusConfig = {
  dot:   'bg-zinc-500',
  pill:  'bg-zinc-800/80 border border-zinc-700/60',
  text:  'text-zinc-300',
  glow:  '',
  label: '',
};

export interface StatusBadgeDropdownProps {
  appointmentId: string;
  status: AppointmentStatus;
  onStatusChange: (appointmentId: string, newStatus: string) => Promise<void>;
  isUpdating: boolean;
}

export function StatusBadgeDropdown({
  appointmentId,
  status,
  onStatusChange,
  isUpdating,
}: StatusBadgeDropdownProps) {
  const norm = cleanStatus(status);
  const cfg =
    STATUS_CONFIG[norm] ?? {
      ...FALLBACK_CONFIG,
      label: norm ? norm.charAt(0).toUpperCase() + norm.slice(1) : 'Confirmed',
    };

  const handleSelect = async (optValue: string) => {
    if (norm === optValue) return;
    await onStatusChange(appointmentId, optValue);
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          id={`status-dropdown-${appointmentId}`}
          disabled={isUpdating}
          className={`group cursor-pointer inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
            cfg.pill
          } ${cfg.text} ${cfg.glow} active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed`}
          title="Click to change status"
        >
          {isUpdating ? (
            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          ) : (
            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
          )}
          <span>{cfg.label}</span>
          <ChevronDown
            className="h-3 w-3 shrink-0 opacity-70 transition-transform duration-200 group-data-[state=open]:rotate-180 group-hover:opacity-100"
          />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-[150px] overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900/95 p-1 shadow-2xl backdrop-blur-xl ring-1 ring-white/10 animate-in fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
          onClick={(e) => e.stopPropagation()}
        >
          <DropdownMenu.Label className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Set Status
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-zinc-800" />
          {STATUS_OPTIONS.map((opt) => {
            const isSelected = norm === opt.value;
            return (
              <DropdownMenu.Item
                key={opt.value}
                onSelect={() => handleSelect(opt.value)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium outline-none transition-colors select-none ${
                  isSelected
                    ? `${opt.text} bg-zinc-800/90 font-semibold`
                    : 'text-zinc-300 hover:bg-zinc-800/70 hover:text-white focus:bg-zinc-800/70 focus:text-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full shrink-0 ${opt.dot}`} />
                  <span>{opt.label}</span>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 opacity-90" />}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

// Backward compatibility alias
export { StatusBadgeDropdown as StatusDropdown };

// ─── Filter Tabs ──────────────────────────────────────────────────────────────

const FILTER_TABS: { label: string; value: StatusFilter; activeClass: string }[] = [
  {
    label: 'All',
    value: 'all',
    activeClass: 'bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm',
  },
  {
    label: 'Confirmed',
    value: 'confirmed',
    activeClass: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.15)]',
  },
  {
    label: 'Completed',
    value: 'completed',
    activeClass: 'bg-zinc-700/50 text-zinc-200 border border-zinc-600/50 shadow-[0_0_10px_rgba(161,161,170,0.12)]',
  },
  {
    label: 'Rescheduled',
    value: 'rescheduled',
    activeClass: 'bg-purple-500/20 text-purple-400 border border-purple-500/30 shadow-[0_0_10px_rgba(168,85,247,0.15)]',
  },
  {
    label: 'No-Show',
    value: 'no-show',
    activeClass: 'bg-rose-500/20 text-rose-400 border border-rose-500/30 shadow-[0_0_10px_rgba(244,63,94,0.15)]',
  },
  {
    label: 'Cancelled',
    value: 'cancelled',
    activeClass: 'bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.15)]',
  },
];

// ─── Skeleton Loader ──────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="border-b border-zinc-800/60">
      {[...Array(7)].map((_, i) => (
        <td key={i} className="px-4 py-4">
          <div className="h-3.5 w-full animate-pulse rounded-md bg-zinc-800" />
        </td>
      ))}
    </tr>
  );
}

function DeleteConfirmationModal({
  appointment,
  onClose,
  onConfirm,
  isDeleting,
}: {
  appointment: Appointment | null;
  onClose: () => void;
  onConfirm: (appointmentId: string) => Promise<void>;
  isDeleting: boolean;
}) {
  if (!appointment) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="w-full max-w-md rounded-2xl border border-red-500/30 bg-zinc-900 shadow-2xl p-6 text-zinc-100"
      >
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500/10 text-red-400 ring-1 ring-red-500/20">
            <Trash2 className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold text-white">Delete Appointment</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Are you sure you want to delete this appointment for{' '}
              <span className="font-semibold text-zinc-100">{appointment.client_name}</span>? This action cannot be undone.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-zinc-800/80 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(appointment.id)}
            disabled={isDeleting}
            className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-red-500 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" /> Delete Appointment
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Service → Provider/Room Auto-Assignment Map ────────────────────────────
// Keywords are matched case-insensitively against service_type.
const SERVICE_PROVIDER_MAP: {
  keywords: string[];
  provider: string;
  room_number: string;
}[] = [
  {
    // Room 1 – Dr. Sarah Chen (Injectables & Aesthetics)
    keywords: ['botox', 'filler', 'dysport', 'xeomin', 'kybella', 'prp', 'injectable', 'neurotoxin', 'lip filler', 'cheek filler', 'juvederm', 'restylane'],
    provider: 'Dr. Sarah Chen',
    room_number: 'Room 1',
  },
  {
    // Room 2 – Emma Watson, RN (Laser & Body Contouring)
    keywords: ['laser', 'ipl', 'body contouring', 'coolsculpting', 'sculpt', 'hair removal', 'tattoo removal', 'photofacial', 'fraxel', 'morpheus', 'radio', 'rf', 'ultherapy', 'hifu', 'weight loss'],
    provider: 'Emma Watson, RN',
    room_number: 'Room 2',
  },
  {
    // Room 3 – Jessica Miller, LE (Facials & Skin Therapy)
    keywords: ['facial', 'hydrafacial', 'peel', 'microderm', 'dermaplaning', 'extraction', 'mask', 'skin therapy', 'brightening', 'acne', 'anti-aging', 'vitamin c', 'exfol'],
    provider: 'Jessica Miller, LE',
    room_number: 'Room 3',
  },
];

function inferProviderFromService(serviceType: string): { provider: string; room_number: string } | null {
  const lower = serviceType.toLowerCase();
  for (const entry of SERVICE_PROVIDER_MAP) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return { provider: entry.provider, room_number: entry.room_number };
    }
  }
  return null;
}

/**
 * Convert a "yyyy-MM-dd'T'HH:mm" datetime-local string into an ISO-8601
 * string anchored to America/New_York, avoiding UTC double-conversion.
 *
 * The browser's datetime-local input always stores a wall-clock value with
 * NO timezone. Feeding it to `new Date()` causes Node/V8 to interpret it as
 * LOCAL time (or UTC in some environments), which shifts the hour by the
 * host offset.  Instead we resolve the current ET offset (either -05:00 in
 * EST or -04:00 in EDT) and append it explicitly so the resulting ISO string
 * is unambiguously Eastern.
 */
function localDatetimeToEasternISO(localDatetime: string): string {
  if (!localDatetime) return new Date().toISOString();
  try {
    // Parse the wall-clock value as if it were UTC, then figure out what
    // offset New York actually observes for that moment.
    const [datePart, timePart] = localDatetime.split('T');
    const [year, month, day] = datePart.split('-').map(Number);
    const [hour, minute] = (timePart || '00:00').split(':').map(Number);

    // Build a Date at noon UTC on that calendar day to get the right DST offset
    // for Eastern time (avoids midnight DST edge cases).
    const probe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const etOffset = getEasternOffsetMinutes(probe); // e.g. -300 (EST) or -240 (EDT)
    const sign = etOffset <= 0 ? '-' : '+';
    const absOffset = Math.abs(etOffset);
    const offsetHH = String(Math.floor(absOffset / 60)).padStart(2, '0');
    const offsetMM = String(absOffset % 60).padStart(2, '0');
    const offsetStr = `${sign}${offsetHH}:${offsetMM}`;

    const pad = (n: number) => String(n).padStart(2, '0');
    return `${datePart}T${pad(hour)}:${pad(minute)}:00${offsetStr}`;
  } catch {
    // Fallback: return as-is with Eastern offset best-guess
    return localDatetime + ':00-05:00';
  }
}

/** Returns the UTC offset in minutes for America/New_York at a given instant. */
function getEasternOffsetMinutes(date: Date): number {
  try {
    // Use Intl to get the numeric offset string, e.g. "GMT-4" or "GMT-5"
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT-5';
    // tzPart looks like "GMT-5" or "GMT-4"
    const match = tzPart.match(/GMT([+-])(\d+)(?::(\d+))?/);
    if (!match) return -300;
    const sign = match[1] === '+' ? 1 : -1;
    const hours = parseInt(match[2], 10);
    const minutes = parseInt(match[3] || '0', 10);
    return sign * (hours * 60 + minutes);
  } catch {
    return -300; // Default to EST
  }
}

/** Canonical list of providers shown in the edit-modal dropdown. */
const PROVIDER_OPTIONS: { label: string; provider: string; room_number: string }[] = [
  { label: 'Dr. Sarah Chen — Room 1 (Injectables & Aesthetics)', provider: 'Dr. Sarah Chen', room_number: 'Room 1' },
  { label: 'Emma Watson, RN — Room 2 (Laser & Body Contouring)', provider: 'Emma Watson, RN', room_number: 'Room 2' },
  { label: 'Jessica Miller, LE — Room 3 (Facials & Skin Therapy)', provider: 'Jessica Miller, LE', room_number: 'Room 3' },
];

function EditAppointmentModal({
  appointment,
  onClose,
  onSave,
  onDelete,
}: {
  appointment: Appointment;
  onClose: () => void;
  onSave: (updated: Appointment) => Promise<void>;
  onDelete?: (appointment: Appointment) => void;
}) {
  const startTimeVal =
    appointment.start_time ||
    appointment.appointment_time ||
    appointment.date ||
    appointment.created_at ||
    new Date().toISOString();

  const initialLocalDatetime = useMemo(() => {
    try {
      return formatInTimeZone(
        new Date(startTimeVal),
        TIME_ZONE,
        "yyyy-MM-dd'T'HH:mm"
      );
    } catch {
      return new Date(startTimeVal).toISOString().slice(0, 16);
    }
  }, [startTimeVal]);

  const [clientName, setClientName] = useState(appointment.client_name || '');
  const [phone, setPhone] = useState(appointment.phone || '');
  const [service, setService] = useState(appointment.service_type || '');

  // Auto-seed provider: use existing value, or infer from service_type, or empty
  const seedProvider = (() => {
    const existing = (appointment.provider || '').trim();
    if (existing && existing.toLowerCase() !== 'n/a') return existing;
    const inferred = inferProviderFromService(appointment.service_type || '');
    return inferred ? inferred.provider : '';
  })();
  const [provider, setProvider] = useState(seedProvider);

  // Derive initial room_number from existing record or from inferred provider
  const seedRoom = (() => {
    if (appointment.room_number) return appointment.room_number;
    const matched = PROVIDER_OPTIONS.find((o) => o.provider === seedProvider);
    return matched ? matched.room_number : '';
  })();
  const [roomNumber, setRoomNumber] = useState(seedRoom);

  const [status, setStatus] = useState<AppointmentStatus>(appointment.status);
  const [cancellationReason, setCancellationReason] = useState(
    appointment.cancellation_reason || ''
  );
  const [localStart, setLocalStart] = useState(initialLocalDatetime);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-update provider when service changes (only if provider is still blank/inferred)
  const handleServiceChange = (val: string) => {
    setService(val);
    // Only auto-fill provider if the user hasn't manually set a custom provider
    const inferred = inferProviderFromService(val);
    setProvider((prev) => {
      const isDefault = SERVICE_PROVIDER_MAP.some((e) => e.provider === prev) || prev === '';
      if (isDefault && inferred) {
        // Also sync the room when auto-assigning
        const matched = PROVIDER_OPTIONS.find((o) => o.provider === inferred.provider);
        if (matched) setRoomNumber(matched.room_number);
        return inferred.provider;
      }
      return prev;
    });
  };

  const handleProviderChange = (selectedProvider: string) => {
    setProvider(selectedProvider);
    const matched = PROVIDER_OPTIONS.find((o) => o.provider === selectedProvider);
    setRoomNumber(matched ? matched.room_number : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !phone.trim() || !service.trim()) {
      setError('Please fill in all required fields.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      // Build the ISO string anchored to Eastern Time — avoids UTC double-conversion.
      const newIso = localDatetimeToEasternISO(localStart);

      // If provider is still blank, try one final inference from the latest service value.
      const finalProvider = provider.trim() || inferProviderFromService(service.trim())?.provider || null;
      const finalRoom = roomNumber.trim() || inferProviderFromService(service.trim())?.room_number || null;

      const updatedRecord: Appointment = {
        ...appointment,
        client_name: clientName.trim(),
        phone: phone.trim(),
        service_type: service.trim(),
        provider: finalProvider,
        provider_name: finalProvider,  // sync both column names
        room_number: finalRoom,
        status,
        cancellation_reason:
          status === 'cancelled' ? cancellationReason.trim() || null : null,
        start_time: newIso,
      };

      await onSave(updatedRecord);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update appointment. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl p-6 text-zinc-100"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400">
              <Edit2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-white">Edit Appointment</h3>
              <p className="text-xs text-zinc-500">Update schedule, client, or provider details</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-950/40 border border-red-500/30 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Client Name
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              required
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                Service Type
              </label>
              <input
                type="text"
                value={service}
                onChange={(e) => handleServiceChange(e.target.value)}
                required
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                Provider &amp; Room
              </label>
              <select
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              >
                <option value="">— Select Provider —</option>
                {PROVIDER_OPTIONS.map((opt) => (
                  <option key={opt.provider} value={opt.provider}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {roomNumber && (
                <p className="mt-1 text-[11px] text-zinc-500 pl-1">
                  Assigned to <span className="text-zinc-300 font-medium">{roomNumber}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              >
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="rescheduled">Rescheduled</option>
                <option value="no-show">No-Show</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Start Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={localStart}
              onChange={(e) => setLocalStart(e.target.value)}
              required
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none [color-scheme:dark]"
            />
          </div>

          {status === 'cancelled' && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                Cancellation Reason
              </label>
              <input
                type="text"
                value={cancellationReason}
                onChange={(e) => setCancellationReason(e.target.value)}
                placeholder="Reason for cancellation..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-zinc-800 pt-4 mt-6">
            {onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(appointment)}
                disabled={isSaving}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors disabled:opacity-50"
                title="Delete this appointment"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Appointment</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-violet-500 transition-all disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" /> Save Changes
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── Main AppointmentsTable Component ─────────────────────────────────────────

export default function AppointmentsTable() {
  const { supabase, revalidate } = useSupabaseRealtime();
  const {
    resendSmsConfirmation,
    triggerOutboundCall,
    sendCustomSms,
    sendingSms,
    callingOut,
    toasts,
    dismissToast,
  } = useN8nWebhooks();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [deletingAppointment, setDeletingAppointment] = useState<Appointment | null>(null);
  const [drawerAppointment, setDrawerAppointment] = useState<Appointment | null>(null);
  const [smsAppointment, setSmsAppointment] = useState<Appointment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // ── Fetch Initial Records ──────────────────────────────────────────────────
  const fetchAppointments = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Initial order by created_at failed, attempting fallback select(*):', error);
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('appointments')
          .select('*');

        if (!fallbackError && fallbackData) {
          setAppointments(fallbackData as Appointment[]);
        } else if (fallbackError) {
          console.error('Failed to fetch appointments:', fallbackError);
        }
      } else if (data) {
        setAppointments(data as Appointment[]);
      }
    } catch (err) {
      console.error('Failed to fetch appointments:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // ── Real-time CDC Subscription (INSERT, UPDATE, DELETE) ───────────────────
  useEffect(() => {
    const channel = supabase
      .channel('realtime-appointments-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const newRow = payload.new as Appointment;
            // Prepend payload.new directly into the local appointments state array
            setAppointments((prev) => [
              newRow,
              ...prev.filter((item) => item.id !== newRow.id),
            ]);
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Appointment;
            // Map through appointments state and replace item matching payload.new.id
            setAppointments((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item))
            );
          } else if (payload.eventType === 'DELETE') {
            const oldId = payload.old?.id;
            // Filter out deleted item by payload.old.id
            if (oldId) {
              setAppointments((prev) =>
                prev.filter((item) => item.id !== oldId)
              );
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  // ── Inline Status Change Handler (Optimistic UI + Supabase UPDATE) ─────────
  const handleStatusChange = async (appointmentId: string, newStatus: string) => {
    setUpdatingStatusId(appointmentId);
    const prevAppointments = [...appointments];

    const nowIso = new Date().toISOString();

    // Optimistic UI update with updated_at timestamp
    setAppointments((prev) =>
      prev.map((a) => (a.id === appointmentId ? { ...a, status: newStatus, updated_at: nowIso } : a))
    );

    try {
      const { error } = await supabase
        .from('appointments')
        .update({ status: newStatus, updated_at: nowIso })
        .eq('id', appointmentId);

      if (error) {
        // Fallback in case updated_at column is not present in Supabase table schema
        const { error: retryError } = await supabase
          .from('appointments')
          .update({ status: newStatus })
          .eq('id', appointmentId);
        if (retryError) throw retryError;
      }
      revalidate();
    } catch (err: any) {
      console.error('Failed to update appointment status, rolling back:', err);
      setAppointments(prevAppointments);
      alert(err?.message || 'Failed to update status. Please try again.');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // ── Quick Cancel Handler (Optimistic UI) ───────────────────────────────────
  const handleCancel = async (id: string) => {
    setCancellingId(id);
    const prevAppointments = [...appointments];
    const nowIso = new Date().toISOString();

    // Optimistic UI update
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: 'cancelled', updated_at: nowIso } : a))
    );

    try {
      const { error } = await supabase
        .from('appointments')
        .update({ status: 'cancelled', updated_at: nowIso })
        .eq('id', id);

      if (error) {
        const { error: retryError } = await supabase
          .from('appointments')
          .update({ status: 'cancelled' })
          .eq('id', id);
        if (retryError) throw retryError;
      }
      revalidate();
    } catch (err: any) {
      console.error('Failed to cancel appointment, rolling back:', err);
      setAppointments(prevAppointments);
      alert(err?.message || 'Failed to cancel appointment. Please try again.');
    } finally {
      setCancellingId(null);
    }
  };

  // ── Quick Edit Save Handler (Optimistic UI) ────────────────────────────────
  const handleSaveEdit = async (updated: Appointment) => {
    const prevAppointments = [...appointments];
    const nowIso = new Date().toISOString();

    // Optimistic UI update
    setAppointments((prev) =>
      prev.map((a) => (a.id === updated.id ? { ...updated, updated_at: nowIso } : a))
    );

    try {
      const { error } = await supabase
        .from('appointments')
        .update({
          client_name: updated.client_name,
          phone: updated.phone,
          service_type: updated.service_type,
          // Persist both column variants so SlotAvailability / TodaysSchedule pick it up
          provider: updated.provider,
          provider_name: updated.provider_name ?? updated.provider,
          room_number: updated.room_number ?? null,
          start_time: updated.start_time,
          status: updated.status,
          cancellation_reason: updated.cancellation_reason,
          updated_at: nowIso,
        })
        .eq('id', updated.id);

      if (error) {
        // Fallback if updated_at column is not present in Supabase table schema
        const { error: retryError } = await supabase
          .from('appointments')
          .update({
            client_name: updated.client_name,
            phone: updated.phone,
            service_type: updated.service_type,
            provider: updated.provider,
            provider_name: updated.provider_name ?? updated.provider,
            room_number: updated.room_number ?? null,
            start_time: updated.start_time,
            status: updated.status,
            cancellation_reason: updated.cancellation_reason,
          })
          .eq('id', updated.id);
        if (retryError) throw retryError;
      }
      // Trigger a global revalidate so LiveCalendarView/TodaysSchedule re-fetches
      // today's appointments with the corrected start_time and provider.
      revalidate();
    } catch (err: any) {
      console.error('Failed to save appointment edits, rolling back:', err);
      setAppointments(prevAppointments);
      throw err;
    }
  };

  // ── Delete Handler (Supabase Permanent Removal + Optimistic UI) ───────────
  const handleDeleteAppointment = async (appointmentId: string) => {
    setIsDeleting(true);
    const prevAppointments = [...appointments];

    // Optimistically filter out deleted appointment from local state
    setAppointments((prev) => prev.filter((app) => app.id !== appointmentId));

    try {
      const { error } = await supabase
        .from('appointments')
        .delete()
        .eq('id', appointmentId);

      if (error) {
        console.error('Error deleting appointment:', error);
        setAppointments(prevAppointments);
        alert(error.message || 'Failed to delete appointment. Please try again.');
        return;
      }

      // No revalidate() call needed: the realtime channel patches state in-place.
      setDeletingAppointment(null);
      if (editingAppointment?.id === appointmentId) {
        setEditingAppointment(null);
      }
    } catch (err: any) {
      console.error('Error deleting appointment:', err);
      setAppointments(prevAppointments);
      alert(err?.message || 'Failed to delete appointment. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Filtered Records in Real-time ──────────────────────────────────────────
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return appointments.filter((apt) => {
      const clientName = apt.client_name || apt.customer_name || apt.patient_name || apt.name || '';
      const phone = apt.phone || apt.client_phone || apt.caller_phone || apt.patient_phone || apt.caller_number || '';
      const serviceType = apt.service_type || apt.service || '';
      const provider = apt.provider || '';

      const matchesSearch =
        query === '' ||
        clientName.toLowerCase().includes(query) ||
        phone.includes(query) ||
        serviceType.toLowerCase().includes(query) ||
        provider.toLowerCase().includes(query);

      const normStatus = cleanStatus(getEffectiveStatus(apt));
      const matchesStatus =
        statusFilter === 'all' ||
        normStatus === statusFilter ||
        (statusFilter === 'confirmed' &&
          (normStatus === 'confirmed' || normStatus === 'booked')) ||
        (statusFilter === 'no-show' &&
          (normStatus === 'no-show' || normStatus === 'no_show' || normStatus === 'noshow')) ||
        (statusFilter === 'rescheduled' && normStatus === 'rescheduled');

      return matchesSearch && matchesStatus;
    });
  }, [appointments, search, statusFilter]);

  // ───────────────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/80 backdrop-blur-md shadow-xl overflow-hidden">
        {/* ── Top Bar (Search & Filter Tabs) ── */}
        <div className="flex flex-col gap-3 border-b border-zinc-800/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Search */}
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              id="appointments-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client, phone, provider…"
              className="w-full rounded-xl border border-zinc-800/80 bg-zinc-950/90 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/50 focus:outline-none focus:ring-1 focus:ring-emerald-500/50 transition-colors"
            />
          </div>

          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800/80 bg-zinc-950/90 p-1 overflow-x-auto">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.value}
                id={`filter-tab-${tab.value}`}
                onClick={() => setStatusFilter(tab.value)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                  statusFilter === tab.value
                    ? tab.activeClass
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Table ── */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800/80 text-left bg-zinc-950/40">
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Client Name
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Phone Number
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Service Type
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Provider
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Date &amp; Time
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Status
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {/* Loading skeletons */}
              {isLoading && [...Array(5)].map((_, i) => <SkeletonRow key={i} />)}

              {/* Rows */}
              {!isLoading &&
                filtered.map((apt) => {
                  const clientDisplayName =
                    apt.client_name || apt.customer_name || apt.patient_name || apt.name || 'Valued Client';
                  const phoneDisplay =
                    apt.phone || apt.client_phone || apt.caller_phone || apt.patient_phone || apt.caller_number || 'N/A';
                  const serviceDisplay =
                    apt.service_type || apt.service || 'MedSpa Service';
                  const apptTime =
                    apt.start_time || apt.appointment_time || apt.date || apt.created_at || '';

                  return (
                    <tr
                      key={apt.id}
                      className="group border-b border-zinc-800/60 transition-colors hover:bg-zinc-800/40 cursor-default"
                    >
                      {/* Column 1: Client Name (Bold text) */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="font-semibold text-zinc-100">
                          {clientDisplayName}
                        </span>
                      </td>

                      {/* Column 2: Phone Number */}
                      <td className="px-4 py-4 whitespace-nowrap text-zinc-300 font-mono text-xs">
                        {phoneDisplay}
                      </td>

                      {/* Column 3: Service Type */}
                      <td className="px-4 py-4 text-zinc-300 font-medium">
                        {serviceDisplay}
                      </td>

                      {/* Column 4: Provider */}
                      <td className="px-4 py-4 text-zinc-400">
                        {apt.provider || 'N/A'}
                      </td>

                      {/* Column 5: Date & Time (Explicit Eastern Time) */}
                      <td className="px-4 py-4 whitespace-nowrap text-zinc-300 text-xs font-medium">
                        {formatAppointmentTime(apptTime, 'MMM d, yyyy, h:mm a')}
                      </td>

                      {/* Column 6: Status Inline Editable Dropdown Badge */}
                      <td className="px-4 py-4 whitespace-nowrap">
                        <StatusBadgeDropdown
                          appointmentId={apt.id}
                          status={getEffectiveStatus(apt)}
                          onStatusChange={handleStatusChange}
                          isUpdating={updatingStatusId === apt.id}
                        />
                      </td>

                      {/* Column 7: Actions — compact icon-only group */}
                      <td className="px-4 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">

                          {/* 1. Call Log / Transcript Viewer (Purple phone icon) */}
                          <SimpleTooltip content="View Call Log & Transcript" side="top">
                            <button
                              id={`view-btn-${apt.id}`}
                              onClick={() => setDrawerAppointment(apt)}
                              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-400 transition-all duration-200 hover:border-violet-500/50 hover:bg-violet-500/20 hover:scale-105 active:scale-95"
                              aria-label="View Call Log & Transcript"
                            >
                              <PhoneCall className="h-3.5 w-3.5" />
                            </button>
                          </SimpleTooltip>

                          {/* 2. Send SMS (Paper plane icon) */}
                          <SimpleTooltip content="Send SMS to Client" side="top">
                            <button
                              id={`sms-btn-${apt.id}`}
                              onClick={() => setSmsAppointment(apt)}
                              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg border border-sky-500/25 bg-sky-500/10 text-sky-400 transition-all duration-200 hover:border-sky-500/50 hover:bg-sky-500/20 hover:scale-105 active:scale-95"
                              aria-label="Send SMS to Client"
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          </SimpleTooltip>

                          {/* 3. Edit Appointment (Pencil icon) */}
                          <SimpleTooltip content="Edit Appointment Details" side="top">
                            <button
                              id={`edit-btn-${apt.id}`}
                              onClick={() => setEditingAppointment(apt)}
                              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700/60 bg-zinc-800/70 text-zinc-300 transition-all duration-200 hover:border-zinc-600 hover:bg-zinc-700/90 hover:text-zinc-100 hover:scale-105 active:scale-95"
                              aria-label="Edit Appointment"
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                            </button>
                          </SimpleTooltip>

                          {/* 4. Cancel / Delete (Trash icon) */}
                          <SimpleTooltip content="Cancel / Delete Appointment" side="top">
                            <button
                              id={`delete-btn-${apt.id}`}
                              onClick={() => setDeletingAppointment(apt)}
                              disabled={deletingAppointment?.id === apt.id && isDeleting}
                              className="cursor-pointer flex h-7 w-7 items-center justify-center rounded-lg border border-red-500/25 bg-red-500/10 text-red-400 transition-all duration-200 hover:border-red-500/50 hover:bg-red-500/20 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                              aria-label="Cancel / Delete Appointment"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </SimpleTooltip>

                        </div>
                      </td>
                    </tr>
                  );
                })}

              {/* Empty state */}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-3 text-zinc-500">
                      <CalendarOff className="h-10 w-10 text-zinc-600" />
                      <p className="text-sm font-semibold text-zinc-300">No appointments found</p>
                      <p className="text-xs text-zinc-400">
                        {search || statusFilter !== 'all'
                          ? 'Try adjusting your search query or status filter.'
                          : 'Appointments will appear here once booked.'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ── Footer Stats ── */}
        {!isLoading && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-zinc-800/80 bg-zinc-950/40 px-5 py-3 text-xs text-zinc-400">
            <p>
              Showing <span className="font-semibold text-zinc-200">{filtered.length}</span>{' '}
              of <span className="font-semibold text-zinc-200">{appointments.length}</span>{' '}
              appointments
            </p>
            <p className="text-[11px] text-zinc-400">
              All appointments scheduled in Eastern Time ({TIME_ZONE})
            </p>
          </div>
        )}
      </div>

      {/* ── Send SMS Modal ── */}
      <AnimatePresence>
        {smsAppointment && (
          <SendSmsModal
            appointment={smsAppointment}
            onClose={() => setSmsAppointment(null)}
            onSend={sendCustomSms}
            isSending={sendingSms === smsAppointment.id}
          />
        )}
      </AnimatePresence>

      {/* ── Edit Modal ── */}
      <AnimatePresence>
        {editingAppointment && (
          <EditAppointmentModal
            appointment={editingAppointment}
            onClose={() => setEditingAppointment(null)}
            onSave={handleSaveEdit}
            onDelete={(apt) => setDeletingAppointment(apt)}
          />
        )}
      </AnimatePresence>

      {/* ── Delete Confirmation Dialog ── */}
      <AnimatePresence>
        {deletingAppointment && (
          <DeleteConfirmationModal
            appointment={deletingAppointment}
            onClose={() => {
              if (!isDeleting) setDeletingAppointment(null);
            }}
            onConfirm={handleDeleteAppointment}
            isDeleting={isDeleting}
          />
        )}
      </AnimatePresence>

      {/* ── Call Details Slide-Over Drawer ── */}
      <AnimatePresence>
        {drawerAppointment && (
          <CallDetailsDrawer
            appointment={drawerAppointment}
            onClose={() => setDrawerAppointment(null)}
            onResendSms={(apt) => setSmsAppointment(apt)}
            onTriggerCall={triggerOutboundCall}
            isSendingSms={sendingSms === drawerAppointment.id}
            isCallingOut={callingOut === drawerAppointment.id}
          />
        )}
      </AnimatePresence>

      {/* ── Floating Notification Toasts ── */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
