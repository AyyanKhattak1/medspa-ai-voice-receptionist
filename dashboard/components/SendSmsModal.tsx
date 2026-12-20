'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Send,
  User,
  Phone,
  MessageSquare,
  Sparkles,
  Lock,
  Loader2,
  CalendarCheck,
  Bell,
  CalendarClock,
  Edit3,
  RotateCcw,
  ChevronDown,
} from 'lucide-react';
import type { Appointment } from './AppointmentsTable';
import { formatAppointmentDate, formatAppointmentTimeOnly } from '@/lib/utils/formatDate';

export type SmsTemplateType =
  | 'appointment_confirmation'
  | 'appointment_reminder'
  | 'reschedule_notice'
  | 'custom_message';

interface TemplateOption {
  id: SmsTemplateType;
  label: string;
  badge: string;
}

const TEMPLATE_OPTIONS: TemplateOption[] = [
  {
    id: 'appointment_confirmation',
    label: 'Appointment Confirmation',
    badge: 'Default',
  },
  {
    id: 'appointment_reminder',
    label: 'Appointment Reminder',
    badge: 'Reminder',
  },
  {
    id: 'reschedule_notice',
    label: 'Reschedule Notice',
    badge: 'Update',
  },
  {
    id: 'custom_message',
    label: 'Custom Message',
    badge: 'Custom',
  },
];

interface SendSmsModalProps {
  appointment: Appointment;
  onClose: () => void;
  onSend: (payload: {
    phone_number: string;
    client_name: string;
    service_type: string;
    appointment_date: string;
    message: string;
    appointment_id: string;
    template_type?: SmsTemplateType;
  }) => Promise<boolean>;
  isSending?: boolean;
}

export default function SendSmsModal({
  appointment,
  onClose,
  onSend,
  isSending = false,
}: SendSmsModalProps) {
  const [selectedTemplate, setSelectedTemplate] =
    useState<SmsTemplateType>('appointment_confirmation');
  const [messageText, setMessageText] = useState<string>('');
  const [localSending, setLocalSending] = useState(false);

  // Formatted date and time strings for dynamic template population
  const clientName = useMemo(() => {
    return (appointment.client_name || 'Valued Client').trim();
  }, [appointment.client_name]);

  const formattedDate = useMemo(() => {
    return appointment.start_time
      ? formatAppointmentDate(appointment.start_time, 'MMM d, yyyy')
      : 'your scheduled date';
  }, [appointment.start_time]);

  const formattedTime = useMemo(() => {
    return appointment.start_time
      ? formatAppointmentTimeOnly(appointment.start_time, 'h:mm a')
      : 'your scheduled time';
  }, [appointment.start_time]);

  const serviceType = appointment.service_type || 'MedSpa treatment';

  // Generate template text dynamically based on selected template
  const generateTemplateContent = (template: SmsTemplateType): string => {
    switch (template) {
      case 'appointment_confirmation':
        return `Hi ${clientName}, your ${serviceType} appointment is confirmed for ${formattedDate} at ${formattedTime}. Reply C to confirm or call us to reschedule.`;
      case 'appointment_reminder':
        return `Reminder: Hi ${clientName}, you have an upcoming ${serviceType} appointment on ${formattedDate} at ${formattedTime}. Reply C to confirm or call us if you need assistance.`;
      case 'reschedule_notice':
        return `Hi ${clientName}, your ${serviceType} appointment has been rescheduled to ${formattedDate} at ${formattedTime}. Reply C to confirm or call us to choose a different time.`;
      case 'custom_message':
        return `Hi ${clientName}, `;
      default:
        return '';
    }
  };

  // Initialize and update text when template changes
  useEffect(() => {
    setMessageText(generateTemplateContent(selectedTemplate));
  }, [selectedTemplate, clientName, serviceType, formattedDate, formattedTime]);

  // Character count & SMS segment calculation (160 characters per segment standard)
  const charCount = messageText.length;
  const segments = Math.max(1, Math.ceil(charCount / 160));

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || localSending || isSending) return;

    setLocalSending(true);
    try {
      const recipientPhone =
        appointment.phone ||
        appointment.client_phone ||
        appointment.caller_phone ||
        appointment.patient_phone ||
        appointment.caller_number ||
        '';

      const success = await onSend({
        phone_number: recipientPhone,
        client_name: appointment.client_name || clientName,
        service_type: appointment.service_type || serviceType,
        appointment_date: appointment.start_time || appointment.appointment_time || appointment.date || appointment.created_at || new Date().toISOString(),
        message: messageText.trim(),
        appointment_id: appointment.id,
        template_type: selectedTemplate,
      });

      if (success) {
        onClose();
      }
    } finally {
      setLocalSending(false);
    }
  };

  // Close on Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !localSending && !isSending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, localSending, isSending]);

  const isSubmitting = isSending || localSending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', duration: 0.25, stiffness: 350, damping: 25 }}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/80 text-zinc-100"
      >
        {/* ── Modal Header ── */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-400">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Send Client SMS
              </h3>
              <p className="text-xs text-zinc-400">Instant dispatch via Twilio / n8n Webhook</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition-colors disabled:opacity-40"
            title="Close modal (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ── Form Body ── */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* 1. Recipient Header (Auto-filled, Read-only) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Recipient
            </label>
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs sm:text-sm font-bold text-zinc-100">
                    {appointment.client_name}
                  </p>
                  <p className="truncate text-xs font-mono text-emerald-400 font-medium">
                    {appointment.phone}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-800/90 px-2.5 py-1 text-[10px] font-medium text-zinc-400 border border-zinc-700/60 shrink-0">
                <Lock className="h-2.5 w-2.5 text-zinc-500" /> Read-only
              </span>
            </div>
          </div>

          {/* 2. Template Selector Dropdown */}
          <div className="space-y-1.5">
            <label
              htmlFor="sms-template-select"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              Template Selector
            </label>
            <div className="relative">
              <select
                id="sms-template-select"
                value={selectedTemplate}
                onChange={(e) => setSelectedTemplate(e.target.value as SmsTemplateType)}
                disabled={isSubmitting}
                className="w-full appearance-none cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900/90 py-2.5 pl-3.5 pr-10 text-xs sm:text-sm font-medium text-zinc-100 transition-colors focus:border-sky-500/70 focus:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-sky-500/70 disabled:opacity-50"
              >
                {TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-zinc-900 text-zinc-100 py-1">
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-zinc-400">
                <ChevronDown className="h-4 w-4" />
              </div>
            </div>
          </div>

          {/* 3. Message Body (Textarea with live editing) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="sms-message-textarea"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Message Body
              </label>
              <button
                type="button"
                onClick={() => setMessageText(generateTemplateContent(selectedTemplate))}
                className="cursor-pointer flex items-center gap-1 text-[10px] font-medium text-zinc-500 hover:text-sky-400 transition-colors"
                title="Reset to template default"
              >
                <RotateCcw className="h-3 w-3" /> Reset template
              </button>
            </div>

            <textarea
              id="sms-message-textarea"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              rows={4}
              placeholder="Type your message to the client..."
              disabled={isSubmitting}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 p-3.5 text-xs sm:text-sm text-zinc-100 placeholder-zinc-600 transition-colors focus:border-sky-500/70 focus:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-sky-500/70 leading-relaxed disabled:opacity-50 resize-y min-h-[96px]"
            />

            {/* Live Character & Segment Counters */}
            <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-0.5">
              <span>
                <span className="font-semibold text-zinc-300">{charCount}</span> / 160 characters
              </span>
              <span className="font-mono text-zinc-400">
                {segments} SMS segment{segments !== 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {/* ── Footer Actions ── */}
          <div className="flex items-center justify-end gap-3 border-t border-zinc-800/80 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="cursor-pointer rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !messageText.trim()}
              className="cursor-pointer flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2.5 text-xs sm:text-sm font-semibold text-zinc-950 shadow-lg shadow-sky-950/50 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending SMS…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Send SMS</span>
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
