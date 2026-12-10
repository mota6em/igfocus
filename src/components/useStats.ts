import { useEffect, useState } from 'react';
import { EMPTY_TOTALS, type Daily, type Totals, type Unlocks } from '@/src/config/stats';
import { dailyItem, totalsItem, unlocksItem } from '@/src/lib/storage';

export function useStats(): { daily: Daily; totals: Totals; unlocks: Unlocks; loaded: boolean } {
  const [daily, setDaily] = useState<Daily>({});
  const [totals, setTotals] = useState<Totals>(EMPTY_TOTALS);
  const [unlocks, setUnlocks] = useState<Unlocks>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void Promise.all([dailyItem.getValue(), totalsItem.getValue(), unlocksItem.getValue()]).then(
      ([days, sum, have]) => {
        setDaily(days ?? {});
        setTotals({ ...EMPTY_TOTALS, ...(sum ?? {}) });
        setUnlocks(have ?? {});
        setLoaded(true);
      },
    );
    const off = [
      dailyItem.watch((value) => setDaily(value ?? {})),
      totalsItem.watch((value) => setTotals({ ...EMPTY_TOTALS, ...(value ?? {}) })),
      unlocksItem.watch((value) => setUnlocks(value ?? {})),
    ];
    return () => off.forEach((stop) => stop());
  }, []);

  return { daily, totals, unlocks, loaded };
}
