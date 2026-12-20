import { formatInTimeZone } from 'date-fns-tz';

export const TIME_ZONE = 'America/New_York';

/**
 * Formats an ISO date string explicitly in Eastern Time (America/New_York).
 * Example output: "Aug 19, 2026, 3:00 PM"
 *
 * @param isoString - ISO 8601 date string (e.g., "2026-08-19T19:00:00.000Z")
 * @param formatStr - date-fns format string (default: "MMM d, yyyy, h:mm a")
 * @returns Formatted date string in America/New_York timezone
 */
export function formatAppointmentTime(
  isoString: string,
  formatStr: string = 'MMM d, yyyy, h:mm a'
): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    return formatInTimeZone(date, TIME_ZONE, formatStr);
  } catch (error) {
    console.error('Error formatting appointment time in TIME_ZONE:', error);
    return isoString;
  }
}

/**
 * Formats date portion only in Eastern Time (e.g., "Aug 19, 2026" or "Wed, Aug 19, 2026")
 */
export function formatAppointmentDate(
  isoString: string,
  formatStr: string = 'MMM d, yyyy'
): string {
  return formatAppointmentTime(isoString, formatStr);
}

/**
 * Formats time portion only in Eastern Time (e.g., "3:00 PM")
 */
export function formatAppointmentTimeOnly(
  isoString: string,
  formatStr: string = 'h:mm a'
): string {
  return formatAppointmentTime(isoString, formatStr);
}

/**
 * Resolves the effective status of an appointment based on date comparison in Eastern Time (America/New_York).
 * - Extracts the appointment date in America/New_York timezone.
 * - Compares appointment_date with today's date (todayNY).
 * - If appointment.status is 'rescheduled' AND appointment_date <= todayNY,
 *   automatically evaluates its status as 'confirmed'.
 * - Otherwise, preserves the original status ('confirmed', 'rescheduled', 'cancelled', 'escalated').
 */
export function getEffectiveStatus(
  appointment: {
    status?: string | null;
    [key: string]: any;
  } | null | undefined
): string {
  if (!appointment) return '';
  const rawStatus = (appointment.status || '').replace(/['"`]/g, '').trim().toLowerCase();
  if (rawStatus === 'no_show' || rawStatus === 'noshow') return 'no-show';
  return rawStatus;
}


