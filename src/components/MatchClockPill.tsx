import React, { useSyncExternalStore } from 'react';
import { Clock } from 'lucide-react';
import { CountdownStore, formatCountdownClock } from '../utils/matchClockStore';

interface MatchClockPillProps {
  store: CountdownStore;
}

const MatchClockPillInner: React.FC<MatchClockPillProps> = ({ store }) => {
  const seconds = useSyncExternalStore(
    store.subscribe,
    store.getSeconds,
    store.getSeconds
  );
  const isUrgent = seconds <= 60;

  return (
    <div
      data-testid="bt-match-clock"
      role="timer"
      aria-label="Thời gian còn lại của ván đấu"
      className={`px-3 py-1 rounded-full bt-casual-modal text-[11px] sm:text-xs font-mono-num font-black flex items-center gap-1.5 whitespace-nowrap ${
        isUrgent ? 'text-rose-600 border-rose-300' : 'text-[#141c2b]'
      }`}
    >
      <Clock
        className={`h-3.5 w-3.5 shrink-0 ${
          isUrgent ? 'text-rose-600' : 'text-[#525e73]'
        }`}
        aria-hidden="true"
      />
      <span>{formatCountdownClock(seconds)}</span>
    </div>
  );
};

export const MatchClockPill = React.memo(MatchClockPillInner);
MatchClockPill.displayName = 'MatchClockPill';
