'use client';

import { useEffect, useState } from 'react';
import { Flame, Clock } from 'lucide-react';

export interface ProductOfferConfig {
  enabled: boolean;
  label: string;
  ends_at: string | null;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function calculateTimeLeft(endsAt: string): TimeLeft | null {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (diff <= 0 || Number.isNaN(diff)) return null;

  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function ProductOfferCountdown({
  offer,
  variant = 'banner',
}: {
  offer: ProductOfferConfig | null;
  variant?: 'banner' | 'sidebar';
}) {
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(() => {
    if (!offer?.enabled || !offer.ends_at) return null;
    return calculateTimeLeft(offer.ends_at);
  });

  useEffect(() => {
    if (!offer?.enabled || !offer.ends_at) {
      setTimeLeft(null);
      return;
    }

    const update = () => {
      setTimeLeft(calculateTimeLeft(offer.ends_at!));
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [offer?.enabled, offer?.ends_at]);

  if (!offer?.enabled || !offer.label || !offer.ends_at || !timeLeft) {
    return null;
  }

  const units = [
    { label: 'Days', value: pad(timeLeft.days) },
    { label: 'Hrs', value: pad(timeLeft.hours) },
    { label: 'Min', value: pad(timeLeft.minutes) },
    { label: 'Sec', value: pad(timeLeft.seconds) },
  ];

  if (variant === 'banner') {
    return (
      <div className="sticky top-16 z-40 -mx-4 px-4 sm:mx-0 sm:px-0 mb-6">
        <div className="sm:rounded-2xl border-y sm:border border-rose-500/30 bg-background/95 backdrop-blur-md bg-gradient-to-r from-rose-500/15 via-amber-500/10 to-orange-500/15 px-4 py-2.5 sm:px-6 sm:py-3 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold uppercase tracking-wider shadow-sm">
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>{offer.label}</span>
            </div>
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Ends soon</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:flex sm:items-center sm:gap-2.5 text-center">
            {units.map((unit) => (
              <div
                key={unit.label}
                className="rounded-lg bg-background/90 dark:bg-black/50 border border-rose-500/20 px-2.5 py-1.5 sm:min-w-[54px]"
              >
                <div className="text-base sm:text-lg font-extrabold font-mono text-foreground leading-none tabular-nums">
                  {unit.value}
                </div>
                <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground mt-0.5">
                  {unit.label}
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-5 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/10 via-amber-500/10 to-orange-500/10 p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500 text-white text-xs font-extrabold uppercase tracking-wider shadow-sm">
          <Flame className="w-3.5 h-3.5 fill-current" />
          <span>{offer.label}</span>
        </div>
        <div className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
          <Clock className="w-3.5 h-3.5" />
          <span>Ends soon</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        {units.map((unit) => (
          <div
            key={unit.label}
            className="rounded-xl bg-background/80 dark:bg-black/40 border border-rose-500/20 py-2 px-1"
          >
            <div className="text-lg sm:text-xl font-extrabold font-mono text-foreground leading-none tabular-nums">
              {unit.value}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mt-1">
              {unit.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
