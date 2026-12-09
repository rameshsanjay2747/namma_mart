import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

// Bottom sheet on phones, centred card on bigger screens
export default function Sheet({ open, onClose, title, children, tall }) {
  useEffect(() => {
    if (!open) return
    const h = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = '' }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
            className={`w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-3xl ${tall ? 'h-[92vh] md:h-auto md:max-h-[90vh]' : 'max-h-[88vh]'} overflow-y-auto safe-b shadow-2xl`}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }}>
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100">
              <h2 className="font-extrabold text-lg text-slate-900">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="h-8 w-8 grid place-items-center rounded-full bg-slate-100 text-slate-600"><X size={16} /></button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
