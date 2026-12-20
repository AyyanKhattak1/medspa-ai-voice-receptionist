'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSupabaseRealtime } from '@/providers/SupabaseRealtimeProvider';
import type { CallLog } from '@/components/CallLogsViewer';

export function useCallLogs() {
  const { supabase } = useSupabaseRealtime();
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [selectedEscalation, setSelectedEscalation] = useState<CallLog | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // ── Fetch Initial Call Logs ────────────────────────────────────────────────
  const fetchCallLogs = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('call_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        console.error('[useCallLogs] fetch error:', error);
      } else if (data) {
        setCallLogs(data as CallLog[]);
      }
    } catch (err) {
      console.error('[useCallLogs] unexpected error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchCallLogs();
  }, [fetchCallLogs]);

  // ── Realtime CDC Subscription ──────────────────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'call_logs',
        },
        (payload) => {
          const newLog = payload.new as CallLog;

          // Automatically append new call log / escalation to state
          setCallLogs((prev) => [newLog, ...prev.filter((l) => l.id !== newLog.id)]);

          // Trigger escalation modal pop-up if action_required / outcome is escalated
          if (
            newLog.outcome === 'escalated' ||
            (newLog as any).action_required ||
            (newLog as any).status === 'escalated' ||
            (newLog as any).needs_human_followup
          ) {
            setSelectedEscalation(newLog);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'call_logs',
        },
        (payload) => {
          const updated = payload.new as CallLog;
          setCallLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'call_logs',
        },
        (payload) => {
          const deleted = payload.old as Partial<CallLog>;
          if (deleted?.id) {
            setCallLogs((prev) => prev.filter((l) => l.id !== deleted.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  return {
    callLogs,
    setCallLogs,
    selectedEscalation,
    setSelectedEscalation,
    isLoading,
    refetch: fetchCallLogs,
  };
}
