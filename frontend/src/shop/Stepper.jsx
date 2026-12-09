import { Minus, Plus } from 'lucide-react'

export function Stepper({ label, onMinus, onPlus, small }) {
  return (
    <div className={`inline-flex items-center justify-between rounded-xl bg-brand-600 text-white font-extrabold ${small ? 'h-8 min-w-[88px] text-sm' : 'h-9 min-w-[104px]'}`}>
      <button aria-label="Less" onClick={onMinus} className="h-full px-2.5 grid place-items-center active:scale-90"><Minus size={15} /></button>
      <span className="px-1 text-center">{label}</span>
      <button aria-label="More" onClick={onPlus} className="h-full px-2.5 grid place-items-center active:scale-90"><Plus size={15} /></button>
    </div>
  )
}

export const AddButton = ({ onClick, children = 'ADD', disabled }) => (
  <button onClick={onClick} disabled={disabled} className="h-9 min-w-[76px] px-3 rounded-xl border border-brand-600 bg-brand-50 text-brand-700 font-extrabold text-sm active:scale-95 transition disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400">{children}</button>
)
