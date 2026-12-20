'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createClient,
  RealtimeChannel,
  RealtimePostgresChangesPayload,
  SupabaseClient,
} from '@supabase/supabase-js';

// ─── Types ──────────────────────────────────────────────────────────────────

export type SupportedTable = 'appointments' | 'escalations' | 'call_logs';

export type TableEventPayload<T extends Record<string, any> = Record<string, any>> =
  RealtimePostgresChangesPayload<T>;

export type TableChangeHandler<T extends Record<string, any> = Record<string, any>> = (
  payload: TableEventPayload<T>
) => void;

export interface SupabaseRealtimeContextType {
  supabase: SupabaseClient;
  isConnected: boolean;
  channelStatus: string;
  latestPayload: TableEventPayload | null;
  appointmentsVersion: number;
  escalationsVersion: number;
  callLogsVersion: number;
  revalidate: (table?: SupportedTable | 'all') => void;
  subscribeToTable: <T extends Record<string, any> = Record<string, any>>(
    table: SupportedTable | '*',
    callback: TableChangeHandler<T>
  ) => () => void;
}

// ─── Context ────────────────────────────────────────────────────────────────

const SupabaseRealtimeContext = createContext<SupabaseRealtimeContextType | null>(null);

// ─── Provider Component ─────────────────────────────────────────────────────

interface SupabaseRealtimeProviderProps {
  children: React.ReactNode;
}

export function SupabaseRealtimeProvider({ children }: SupabaseRealtimeProviderProps) {
  // Initialize client once with env variables
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  const supabase = useMemo(() => {
    return createClient(supabaseUrl, supabaseAnonKey);
  }, [supabaseUrl, supabaseAnonKey]);

  const [channelStatus, setChannelStatus] = useState<string>('CONNECTING');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [latestPayload, setLatestPayload] = useState<TableEventPayload | null>(null);

  // Version counters to trigger re-renders / revalidations across listening components
  const [appointmentsVersion, setAppointmentsVersion] = useState<number>(0);
  const [escalationsVersion, setEscalationsVersion] = useState<number>(0);
  const [callLogsVersion, setCallLogsVersion] = useState<number>(0);

  // Registry of listener callbacks for sub-components
  const listenersRef = useRef<Map<string, Set<TableChangeHandler>>>(new Map());

  // Manual revalidate callback
  const revalidate = useCallback((table?: SupportedTable | 'all') => {
    if (!table || table === 'all') {
      setAppointmentsVersion((v) => v + 1);
      setEscalationsVersion((v) => v + 1);
      setCallLogsVersion((v) => v + 1);
      return;
    }

    if (table === 'appointments') setAppointmentsVersion((v) => v + 1);
    if (table === 'escalations') setEscalationsVersion((v) => v + 1);
    if (table === 'call_logs') setCallLogsVersion((v) => v + 1);
  }, []);

  // Dispatch payload to registered callbacks
  const notifyListeners = useCallback(
    (table: string, payload: TableEventPayload) => {
      setLatestPayload(payload);

      // Increment version counter for corresponding table
      if (table === 'appointments') setAppointmentsVersion((v) => v + 1);
      else if (table === 'escalations') setEscalationsVersion((v) => v + 1);
      else if (table === 'call_logs') setCallLogsVersion((v) => v + 1);

      // Notify table-specific listeners
      const tableListeners = listenersRef.current.get(table);
      if (tableListeners) {
        tableListeners.forEach((cb) => {
          try {
            cb(payload);
          } catch (err) {
            console.error(`Error in realtime listener for ${table}:`, err);
          }
        });
      }

      // Notify wildcard listeners
      const wildcardListeners = listenersRef.current.get('*');
      if (wildcardListeners) {
        wildcardListeners.forEach((cb) => {
          try {
            cb(payload);
          } catch (err) {
            console.error(`Error in wildcard realtime listener:`, err);
          }
        });
      }
    },
    []
  );

  // Subscription registration callback for child components
  const subscribeToTable = useCallback(
    <T extends Record<string, any> = Record<string, any>>(
      table: SupportedTable | '*',
      callback: TableChangeHandler<T>
    ) => {
      if (!listenersRef.current.has(table)) {
        listenersRef.current.set(table, new Set());
      }
      const set = listenersRef.current.get(table)!;
      set.add(callback as TableChangeHandler);

      return () => {
        set.delete(callback as TableChangeHandler);
        if (set.size === 0) {
          listenersRef.current.delete(table);
        }
      };
    },
    []
  );

  // Single global channel subscription on mount
  useEffect(() => {
    if (!supabaseUrl || !supabaseAnonKey) {
      setChannelStatus('MISSING_CREDENTIALS');
      return;
    }

    const channel: RealtimeChannel = supabase
      .channel('global-postgres-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        (payload: TableEventPayload) => {
          notifyListeners('appointments', payload);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'escalations' },
        (payload: TableEventPayload) => {
          notifyListeners('escalations', payload);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'call_logs' },
        (payload: TableEventPayload) => {
          notifyListeners('call_logs', payload);
        }
      )
      .subscribe((status) => {
        setChannelStatus(status);
        setIsConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, supabaseUrl, supabaseAnonKey, notifyListeners]);

  const value = useMemo<SupabaseRealtimeContextType>(
    () => ({
      supabase,
      isConnected,
      channelStatus,
      latestPayload,
      appointmentsVersion,
      escalationsVersion,
      callLogsVersion,
      revalidate,
      subscribeToTable,
    }),
    [
      supabase,
      isConnected,
      channelStatus,
      latestPayload,
      appointmentsVersion,
      escalationsVersion,
      callLogsVersion,
      revalidate,
      subscribeToTable,
    ]
  );

  return (
    <SupabaseRealtimeContext.Provider value={value}>
      {children}
    </SupabaseRealtimeContext.Provider>
  );
}

// ─── Custom Hooks ───────────────────────────────────────────────────────────

export function useSupabaseRealtime(): SupabaseRealtimeContextType {
  const context = useContext(SupabaseRealtimeContext);
  if (!context) {
    throw new Error(
      'useSupabaseRealtime must be used within a <SupabaseRealtimeProvider>'
    );
  }
  return context;
}

/**
 * Hook to subscribe to PostgreSQL CDC events on a specific table or all tables (*).
 * Uses the global shared WebSocket channel so no extra socket connections are opened.
 */
export function useRealtimeTableSubscription<T extends Record<string, any> = Record<string, any>>(
  table: SupportedTable | '*',
  callback: TableChangeHandler<T>
) {
  const { subscribeToTable } = useSupabaseRealtime();
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    const unsubscribe = subscribeToTable<T>(table, (payload) => {
      savedCallback.current(payload);
    });
    return unsubscribe;
  }, [table, subscribeToTable]);
}
