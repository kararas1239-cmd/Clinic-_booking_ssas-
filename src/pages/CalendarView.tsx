import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatTime, isSameDay, toDateInputValue } from '@/lib/utils';
import type { Appointment } from '@/lib/types';

interface Props {
  appointments: Appointment[];
  onDayClick: (date: Date) => void;
}

const WEEKDAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

export default function CalendarView({ appointments, onDayClick }: Props) {
  const today = new Date();
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of appointments) {
      if (a.status === 'cancelled') continue;
      const key = toDateInputValue(new Date(a.start_time));
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    }
    return map;
  }, [appointments]);

  const days = useMemo(() => {
    const first = new Date(month);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);

  const monthLabel = month.toLocaleDateString('ar', { month: 'long', year: 'numeric' });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">التقويم</h2>
          <p className="text-sm text-slate-500 mt-0.5">اضغط على أي يوم لعرض مواعيده أو إضافة موعد.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors" aria-label="الشهر التالي">
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="font-semibold text-slate-900 min-w-[9rem] text-center">{monthLabel}</span>
          <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors" aria-label="الشهر السابق">
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-100">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-2.5 text-center text-xs font-semibold text-slate-400">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const inMonth = d.getMonth() === month.getMonth();
            const appts = byDay.get(toDateInputValue(d)) ?? [];
            const isToday = isSameDay(d, today);
            return (
              <button
                key={d.toISOString()}
                type="button"
                onClick={() => onDayClick(d)}
                className={`min-h-24 p-2 text-right border-b border-l border-slate-100 last:border-l-0 hover:bg-teal-50/40 transition-colors ${
                  inMonth ? '' : 'bg-slate-50/50'
                }`}
              >
                <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm ${
                  isToday ? 'bg-teal-600 text-white font-semibold' : inMonth ? 'text-slate-700' : 'text-slate-400'
                }`}>
                  {d.getDate()}
                </span>
                <div className="mt-1 space-y-0.5">
                  {appts.slice(0, 2).map((a) => (
                    <p key={a.id} className={`text-[11px] px-1.5 py-0.5 rounded truncate ${
                      a.status === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-teal-50 text-teal-700'
                    }`}>
                      {a.client_name} {formatTime(a.start_time)}
                    </p>
                  ))}
                  {appts.length > 2 && <p className="text-[11px] text-slate-400 px-1.5">+{appts.length - 2} أخرى</p>}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
