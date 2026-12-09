import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Printer } from 'lucide-react'
import { fmtQty, mediaUrl, payName } from '../api'
import { Modal } from './ui.jsx'

const n2 = (v) => Number(v || 0).toFixed(2)
const when = (d) => new Date(d).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// What one printed bill line looks like:  "Coconut Oil 1 L bottle   195.00   2   390.00"
export function ReceiptBody({ order, shop, width = 80 }) {
  const w = Number(width || shop?.paper_width || 80)
  const fs = w === 58 ? 11 : 12.5
  const items = order.items || []
  const mrpTotal = Number(order.mrp_total) || Number(order.total_amount)
  const saved = Number(order.you_saved || 0)
  const qtyCount = items.length
  return (
    <div className="receipt" style={{ width: `${w}mm`, padding: '4mm 3mm', fontSize: fs, boxSizing: 'border-box' }}>
      <div style={{ textAlign: 'center' }}>
        {shop?.logo && <img src={mediaUrl(shop.logo)} alt="" style={{ height: w === 58 ? 38 : 50, margin: '0 auto 3px', filter: 'grayscale(1) contrast(1.4)', objectFit: 'contain' }} />}
        <div className="r-b" style={{ fontSize: fs + 4, letterSpacing: 0.5 }}>{(shop?.name || 'Namma Mart').toUpperCase()}</div>
        {shop?.address && <div>{shop.address}</div>}
        {shop?.phone && <div>Ph: {shop.phone}</div>}
        {shop?.gstin && <div>GSTIN: {shop.gstin}</div>}
      </div>
      <div className="r-line" />
      <div className="r-row"><span>Bill No: <b>#{order.id}</b></span><span>{when(order.created_at)}</span></div>
      <div>Customer: {order.customer_name}{order.customer_phone ? ` · ${order.customer_phone}` : ''}</div>
      {order.cashier && <div>Cashier: {order.cashier}</div>}
      {order.order_type === 'online' && order.delivery_address && <div>Deliver to: {order.delivery_address}</div>}
      <div className="r-line" />
      <div className="r-row r-b"><span style={{ flex: 1 }}>Item</span><span style={{ width: '16mm', textAlign: 'right' }}>Rate</span><span style={{ width: '12mm', textAlign: 'right' }}>Qty</span><span style={{ width: '15mm', textAlign: 'right' }}>Amount</span></div>
      <div className="r-line" />
      {items.map((i) => {
        const per = i.pack_label ? '' : i.unit && i.unit !== 'piece' ? `/${i.unit === 'kg' ? 'kg' : 'L'}` : ''
        return (
          <div key={i.id} style={{ marginBottom: 3 }}>
            <div>{i.product_name}{i.pack_label ? ` (${i.pack_label})` : ''}</div>
            <div className="r-row">
              <span style={{ flex: 1 }} />
              <span style={{ width: '16mm', textAlign: 'right' }}>{n2(i.unit_price)}{per}</span>
              <span style={{ width: '12mm', textAlign: 'right' }}>{i.qty_text}</span>
              <span style={{ width: '15mm', textAlign: 'right' }}>{n2(i.amount)}</span>
            </div>
            {Number(i.mrp) > Number(i.unit_price) && <div style={{ fontSize: fs - 1.5 }}>  MRP {n2(i.mrp)} · you save {n2(i.saved)}</div>}
          </div>
        )
      })}
      <div className="r-line" />
      <div className="r-row"><span>Items: {qtyCount}</span><span /></div>
      <div className="r-row"><span>Total MRP</span><span>{n2(mrpTotal)}</span></div>
      {Number(order.subtotal) !== mrpTotal && <div className="r-row"><span>Our price</span><span>{n2(order.subtotal)}</span></div>}
      {Number(order.discount_amount) > 0 && <div className="r-row"><span>Extra discount</span><span>-{n2(order.discount_amount)}</span></div>}
      <div className="r-line" />
      <div className="r-row r-b" style={{ fontSize: fs + 3 }}><span>TOTAL</span><span>₹ {n2(order.total_amount)}</span></div>
      <div className="r-row"><span>Paid ({payName(order.payment_method)})</span><span>{n2(order.paid_amount)}</span></div>
      {Number(order.balance_due) > 0 && <div className="r-row r-b"><span>Balance pending</span><span>{n2(order.balance_due)}</span></div>}
      <div className="r-line" />
      {saved > 0 && (
        <div style={{ textAlign: 'center', border: '1px solid #000', padding: '3px 2px', margin: '4px 0' }}>
          <div className="r-b" style={{ fontSize: fs + 2 }}>YOU SAVED ₹ {n2(saved)}</div>
          <div style={{ fontSize: fs - 1.5 }}>MRP {n2(mrpTotal)} → You paid {n2(order.total_amount)}</div>
        </div>
      )}
      <div style={{ textAlign: 'center', marginTop: 4 }}>{shop?.footer_note || 'Thank you! Visit again.'}</div>
    </div>
  )
}

// Preview + Print button. Printing hides the whole app and prints only the receipt at the shop's paper width (58 / 80 mm).
export function ReceiptModal({ order, shop, onClose, children }) {
  const w = Number(shop?.paper_width || 80)
  useEffect(() => {
    const done = () => document.body.classList.remove('print-receipt')
    window.addEventListener('afterprint', done)
    return () => { window.removeEventListener('afterprint', done); done() }
  }, [])
  const print = () => { document.body.classList.add('print-receipt'); setTimeout(() => window.print(), 50) }
  return (
    <>
      <Modal open={!!order} onClose={onClose} title={order ? `Bill #${order.id}` : ''}>
        {order && (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl bg-slate-200 p-3 grid place-items-center"><div className="shadow-lg"><ReceiptBody order={order} shop={shop} width={w} /></div></div>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={print}><Printer size={16} /> Print bill ({w} mm)</button>
              {children}
            </div>
          </div>
        )}
      </Modal>
      {order && createPortal(
        <div id="receipt-print">
          <style>{`@page { size: ${w}mm auto; margin: 0 }`}</style>
          <ReceiptBody order={order} shop={shop} width={w} />
        </div>, document.body)}
    </>
  )
}
