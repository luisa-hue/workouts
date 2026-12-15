import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { sanitizePlan, type WeekPlan } from './week';

interface WeekState {
  /** False once we know whether a plan exists (from the cache or the database). */
  loading: boolean;
  error: string | null;
  plan: WeekPlan | null;
  save: (plan: WeekPlan) => Promise<void>;
  /** Back to the standard schedule. */
  reset: () => Promise<void>;
}

const CACHE_KEY = 'workouts.week';
const Ctx = createContext<WeekState | null>(null);

/** The last known plan on this device, so the app opens straight into it. undefined = never seen. */
function readCache(): WeekPlan | null | undefined {
  try {
    const v = localStorage.getItem(CACHE_KEY);
    if (v === null) return undefined;
    return v === 'none' ? null : sanitizePlan(JSON.parse(v));
  } catch {
    return undefined;
  }
}

function writeCache(plan: WeekPlan | null) {
  try {
    localStorage.setItem(CACHE_KEY, plan ? JSON.stringify(plan) : 'none');
  } catch {
    /* storage unavailable */
  }
}

export function WeekProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [cached] = useState(readCache);
  const [plan, setPlan] = useState<WeekPlan | null>(cached ?? null);
  const [loading, setLoading] = useState(cached === undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('week_plan')
      .select('days')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(error.message);
        } else {
          const next = sanitizePlan((data as { days?: unknown } | null)?.days);
          setPlan(next);
          writeCache(next);
          setError(null);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(
    async (next: WeekPlan) => {
      const { error } = await supabase
        .from('week_plan')
        .upsert({ user_id: userId, days: next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw new Error(error.message);
      setPlan(next);
      writeCache(next);
      setError(null);
    },
    [userId],
  );

  const reset = useCallback(async () => {
    const { error } = await supabase.from('week_plan').delete().eq('user_id', userId);
    if (error) throw new Error(error.message);
    setPlan(null);
    writeCache(null);
  }, [userId]);

  const value = useMemo<WeekState>(() => ({ loading, error, plan, save, reset }), [loading, error, plan, save, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWeek(): WeekState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWeek must be used inside WeekProvider');
  return v;
}
