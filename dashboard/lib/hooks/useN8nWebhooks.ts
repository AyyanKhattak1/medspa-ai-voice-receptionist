'use client';

import { useState } from 'react';
import type { Appointment } from '@/components/AppointmentsTable';

// ─── Webhook Base URLs (override via .env.local) ──────────────────────────────
// NEXT_PUBLIC_N8N_SMS_WEBHOOK=https://your-n8n-instance/webhook/resend-sms
// NEXT_PUBLIC_N8N_CALL_WEBHOOK=https://your-n8n-instance/webhook/outbound-call

const SMS_WEBHOOK =
  process.env.NEXT_PUBLIC_N8N_SMS_WEBHOOK ||
  'https://your-n8n-instance/webhook/resend-sms';

const CALL_WEBHOOK =
  process.env.NEXT_PUBLIC_N8N_CALL_WEBHOOK ||
  'https://your-n8n-instance/webhook/outbound-call';

// ─── Toast state type ─────────────────────────────────────────────────────────

export type ToastVariant = 'success' | 'error' | 'loading';

export interface ToastMessage {
  id: string;
  message: string;
  variant: ToastVariant;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useN8nWebhooks() {
  const [sendingSms, setSendingSms] = useState<string | null>(null);   // appointmentId
  const [callingOut, setCallingOut] = useState<string | null>(null);   // appointmentId
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // ── Internal toast helpers ──────────────────────────────────────────────────
  const addToast = (message: string, variant: ToastVariant): string => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, variant }]);
    if (variant !== 'loading') {
      setTimeout(() => dismissToast(id), 4000);
    }
    return id;
  };

  const updateToast = (id: string, message: string, variant: ToastVariant) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, message, variant } : t))
    );
    if (variant !== 'loading') {
      setTimeout(() => dismissToast(id), 4000);
    }
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // ── 1. Resend SMS Confirmation ──────────────────────────────────────────────
  const resendSmsConfirmation = async (appointment: Appointment) => {
    if (sendingSms === appointment.id) return; // debounce
    setSendingSms(appointment.id);

    const toastId = addToast('Sending SMS confirmation…', 'loading');

    try {
      const res = await fetch(SMS_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: appointment.phone,
          appointmentId: appointment.id,
          clientName: appointment.client_name,
          appointmentTime: appointment.start_time,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(body || `HTTP ${res.status}`);
      }

      updateToast(toastId, 'SMS confirmation sent successfully! ✓', 'success');
    } catch (err: any) {
      console.error('[n8n] resend-sms error:', err);
      updateToast(
        toastId,
        `SMS failed: ${err?.message ?? 'Unknown error'}`,
        'error'
      );
    } finally {
      setSendingSms(null);
    }
  };

  // ── 2. Trigger AI Outbound Call ─────────────────────────────────────────────
  const triggerOutboundCall = async (
    appointment: Appointment,
    reason: string = 'confirmation'
  ) => {
    if (callingOut === appointment.id) return; // debounce
    setCallingOut(appointment.id);

    const toastId = addToast('Triggering AI outbound call…', 'loading');

    try {
      const res = await fetch(CALL_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: appointment.phone,
          clientName: appointment.client_name,
          reason,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(body || `HTTP ${res.status}`);
      }

      updateToast(toastId, 'AI outbound call triggered! Ava is dialling… ✓', 'success');
    } catch (err: any) {
      console.error('[n8n] outbound-call error:', err);
      updateToast(
        toastId,
        `Call trigger failed: ${err?.message ?? 'Unknown error'}`,
        'error'
      );
    } finally {
      setCallingOut(null);
    }
  };

  // ── 3. Send Custom / Template SMS ──────────────────────────────────────────
  const sendCustomSms = async ({
    phone_number,
    client_name,
    service_type,
    appointment_date,
    message,
    appointment_id,
    template_type,
  }: {
    phone_number: string;
    client_name: string;
    service_type?: string;
    appointment_date?: string;
    message: string;
    appointment_id: string;
    template_type?: string;
  }): Promise<boolean> => {
    const trackingKey = appointment_id || phone_number;
    if (sendingSms === trackingKey) return false;
    setSendingSms(trackingKey);

    const toastId = addToast('Sending SMS…', 'loading');

    try {
      const res = await fetch(SMS_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone_number,
          client_name,
          service_type,
          appointment_date,
          message,
          appointment_id,
          // Compatibility aliases
          recipient_phone: phone_number,
          phone: phone_number,
          appointmentId: appointment_id,
          clientName: client_name,
          template_type,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(body || `HTTP ${res.status}`);
      }

      updateToast(toastId, 'SMS confirmation sent successfully!', 'success');
      return true;
    } catch (err: any) {
      console.error('[n8n] send-custom-sms error:', err);
      updateToast(
        toastId,
        `SMS failed: ${err?.message ?? 'Unknown error'}`,
        'error'
      );
      return false;
    } finally {
      setSendingSms(null);
    }
  };

  return {
    resendSmsConfirmation,
    triggerOutboundCall,
    sendCustomSms,
    sendingSms,
    callingOut,
    toasts,
    dismissToast,
  };
}

