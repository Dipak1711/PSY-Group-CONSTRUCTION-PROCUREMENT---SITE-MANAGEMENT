import type { Event } from '../../types';
import { useApp } from '../../app/session';
import { dateTime } from '../../services/format';
import { Card } from './ui';

export const History = ({ events }: { events: Event[] }) => {
  const { userName } = useApp();
  return (
    <Card title="History">
      <ol className="space-y-3 border-l border-stone-200 pl-4">
        {events.map((e, i) => (
          <li key={i} className="relative text-sm">
            <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-gold" />
            <p className="font-medium text-ink">{e.action}</p>
            {e.remarks && <p className="text-stone-600">{e.remarks}</p>}
            <p className="text-xs text-stone-400">{userName(e.userId)} · {dateTime(e.at)}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
};
