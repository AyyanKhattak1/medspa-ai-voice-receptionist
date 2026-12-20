'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { formatInTimeZone } from 'date-fns-tz';
import { SimpleTooltip } from './ui/tooltip';
import { useSupabaseRealtime } from '@/providers/SupabaseRealtimeProvider';

export interface CallLog {
  id: string;
  created_at?: string | null;
  duration_sec?: number | null;
  duration_seconds?: number | null;
  outcome?: string | null;
  status?: string | null;
  needs_human_followup?: boolean | null;
  [key: string]: any;
}

export interface AICallPerformanceProps {
  callLogs?: CallLog[];
  isLoading?: boolean;
}

export const TIME_ZONE = 'America/New_York';

export default function AICallPerformance({
  callLogs: propsCallLogs,
  isLoading: propsIsLoading = false,
}: AICallPerformanceProps) {
  const { supabase } = useSupabaseRealtime();
  const [internalCallLogs, setInternalCallLogs] = useState<CallLog[]>([]);
  const [internalLoading, setInternalLoading] = useState<boolean>(false);

  // If propsCallLogs is not passed, fetch today's call logs from Supabase
  useEffect(() => {
    if (propsCallLogs === undefined) {
      setInternalLoading(true);
      const fetchLogs = async () => {
        try {
          const todayNY = formatInTimeZone(new Date(), TIME_ZONE, 'yyyy-MM-dd');
          const startOfTodayNY = new Date(`${todayNY}T00:00:00-05:00`).toISOString();
          
          const { data, error } = await supabase
            .from('call_logs')
            .select('*')
            .gte('created_at', startOfTodayNY)
            .order('created_at', { ascending: true });

          if (!error && data) {
            setInternalCallLogs(data as CallLog[]);
          }
        } catch (err) {
          console.error('[AICallPerformance] fetch error:', err);
        } finally {
          setInternalLoading(false);
        }
      };
      fetchLogs();
    }
  }, [propsCallLogs, supabase]);

  const callLogs = propsCallLogs ?? internalCallLogs;
  const isLoading = propsIsLoading || internalLoading;

  // Hourly volume distribution grouped by two-hour blocks in America/New_York
  const hourlyVolume = useMemo(() => {
    const todayNY = formatInTimeZone(new Date(), TIME_ZONE, 'yyyy-MM-dd');

    const blocks = [
      { label: '8 AM', count: 0, startH: 8, endH: 10 },
      { label: '10 AM', count: 0, startH: 10, endH: 12 },
      { label: '12 PM', count: 0, startH: 12, endH: 14 },
      { label: '2 PM', count: 0, startH: 14, endH: 16 },
      { label: '4 PM', count: 0, startH: 16, endH: 18 },
      { label: '6 PM', count: 0, startH: 18, endH: 20 },
      { label: '8 PM', count: 0, startH: 20, endH: 24 },
    ];

    // Filter all records strictly by today's date in America/New_York (startOfTodayNY <= created_at <= endOfTodayNY)
    const todayCalls = callLogs.filter((log) => {
      if (!log.created_at) return false;
      try {
        const d = new Date(log.created_at);
        if (isNaN(d.getTime())) return false;
        return formatInTimeZone(d, TIME_ZONE, 'yyyy-MM-dd') === todayNY;
      } catch {
        return false;
      }
    });

    // Group the call volume by two-hour blocks (8 AM, 10 AM, 12 PM, 2 PM, 4 PM, 6 PM, 8 PM)
    todayCalls.forEach((log) => {
      if (!log.created_at) return;
      try {
        const d = new Date(log.created_at);
        const hourNY = parseInt(formatInTimeZone(d, TIME_ZONE, 'H'), 10);

        for (const block of blocks) {
          if (hourNY >= block.startH && hourNY < block.endH) {
            block.count++;
            break;
          }
        }
      } catch {}
    });

    const maxCount = Math.max(...blocks.map((b) => b.count), 0);

    // If there are 0 calls logged today, all bars reset to 0 at midnight Eastern Time
    return blocks.map((b) => ({
      label: b.label,
      count: b.count,
      height:
        maxCount > 0 && b.count > 0
          ? Math.max(15, Math.round((b.count / maxCount) * 100))
          : 0,
    }));
  }, [callLogs]);

  const totalTodayCalls = useMemo(() => {
    return hourlyVolume.reduce((acc, curr) => acc + curr.count, 0);
  }, [hourlyVolume]);

  return (
    <div className="lg:col-span-2 p-6 rounded-3xl bg-zinc-900/80 border border-zinc-800 backdrop-blur-sm flex flex-col justify-between shadow-xl">
      <div className="flex justify-between items-start mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <h3 className="text-lg font-bold text-zinc-100">AI Call Performance</h3>
          </div>
          <p className="text-xs uppercase tracking-widest text-zinc-400 font-semibold mt-0.5">
            Real-time Voice AI Engagement ({totalTodayCalls}{' '}
            {totalTodayCalls === 1 ? 'call' : 'calls'} today)
          </p>
        </div>
        <SimpleTooltip content="Supabase CDC WebSocket listener active for live updates" side="bottom">
          <span className="cursor-help inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live Realtime
          </span>
        </SimpleTooltip>
      </div>

      {/* Interactive Visual Bar Trend */}
      <div className="h-44 w-full flex flex-col justify-end p-4 border border-zinc-800/80 rounded-2xl bg-zinc-950/60">
        <div className="flex items-end justify-between gap-2 h-28 px-2">
          {hourlyVolume.map((item, idx) => (
            <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
              <span
                className={`text-[10px] font-mono transition-opacity ${
                  item.count > 0
                    ? 'text-emerald-400 font-bold opacity-100'
                    : 'text-zinc-500 opacity-0 group-hover:opacity-100'
                }`}
              >
                {item.count}
              </span>
              <div className="w-full max-w-[28px] bg-zinc-800/80 rounded-t-lg overflow-hidden h-full flex items-end">
                <motion.div
                  key={`${item.label}-${item.count}`}
                  initial={{ height: 0 }}
                  animate={{ height: `${item.height}%` }}
                  transition={{ duration: 0.6, delay: idx * 0.05 }}
                  className={`w-full rounded-t-lg transition-all ${
                    item.count > 0
                      ? 'bg-gradient-to-t from-emerald-600/80 to-emerald-400 group-hover:from-emerald-500 group-hover:to-teal-300 shadow-[0_0_12px_rgba(52,211,153,0.2)]'
                      : 'bg-zinc-800'
                  }`}
                />
              </div>
              <span className="text-[10px] text-zinc-400 font-medium whitespace-nowrap">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export { AICallPerformance };
