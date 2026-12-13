import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Refetch whenever any team member changes any table, so the web and mobile
 * views always show the same live data without a manual refresh.
 */
export function useLiveSync(tables: string[], refetch: () => void) {
  useEffect(() => {
    const key = tables.join(',');
    const channel = supabase
      .channel(`live-sync-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public' }, () => refetch())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, tables);
}
