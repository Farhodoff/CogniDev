import { Check, Flame } from 'lucide-react';
import { useSynapse } from '../lib/store';

export default function DailyChecklist() {
  const { habits, toggleHabitDay } = useSynapse();
  const today = new Date().toISOString().split('T')[0];
  if (habits.length === 0) return null;

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white">Bugungi checklist</h3>
          <p className="text-[11px] text-zinc-500">Kunlik odatlar va fokus ritmi</p>
        </div>
        <Flame size={16} className="text-orange-300" />
      </div>
      <div className="space-y-1.5">
        {habits.map((habit) => {
          const done = Boolean(habit.history[today]);
          return (
            <button key={habit.id} type="button" onClick={() => toggleHabitDay(habit.id, today)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.05]">
              <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${done ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300' : 'border-white/15 text-transparent'}`}><Check size={13} /></span>
              <span className={`min-w-0 flex-1 truncate text-xs ${done ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{habit.title}</span>
              <span className="font-mono text-[10px] text-orange-300">{habit.streak}d</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
