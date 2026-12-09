import { addDays, todayISO } from '../api'

// Date you can TYPE (dd-mm-yyyy digits) or pick from the calendar icon, plus quick buttons for common shelf lives.
export default function DateField({ value, onChange, min, required, id, quick = true }) {
  return (
    <div>
      <input id={id} className="input" type="date" required={required} min={min} value={value || ''} onChange={(e) => onChange(e.target.value)} />
      {quick && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {[['+1 month', 30], ['+3 months', 90], ['+6 months', 180], ['+1 year', 365]].map(([l, d]) => (
            <button key={l} type="button" className="btn-ghost !py-1 !px-2.5 text-xs" onClick={() => onChange(addDays(todayISO(), d))}>{l}</button>
          ))}
        </div>
      )}
    </div>
  )
}
