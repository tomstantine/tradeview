import { useState } from 'react'
import { Modal, Button } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import { useAlerts } from '../../store/alerts'
import { CONDITION_LABEL, isPriceCondition } from '../../alerts/engine'
import { TIMEFRAMES } from '../../lib/timeframes'
import { parseKey, EXCHANGE_LABEL } from '../../lib/symbols'
import { latestPrice } from '../../services/prices'
import { isLiveKey } from '../../services/market'
import type { AlertCondition, AlertRule } from '../../types'
import { toast } from '../../store/toast'

export function AlertDialog({ alert }: { alert?: Partial<AlertRule> }) {
  const close = useUi((s) => s.close)
  const slot = useApp((s) => s.slots[s.active])
  const key = alert?.key ?? slot.key
  const [condition, setCondition] = useState<AlertCondition>(alert?.condition ?? 'crossing')
  const last = latestPrice(key)
  const defaultValue = (c: AlertCondition) =>
    c === 'rsi_overbought' ? 70 : c === 'rsi_oversold' ? 30 : c === 'price_cross_sma' || c === 'price_cross_ema' ? 50 : Number((last ?? 0).toPrecision(8))
  const [value, setValue] = useState<string>(String(alert?.value ?? defaultValue(condition)))
  const [length, setLength] = useState(String(alert?.length ?? 14))
  const [tf, setTf] = useState(alert?.timeframe ?? slot.timeframe)
  const [message, setMessage] = useState(alert?.message ?? '')
  const [once, setOnce] = useState(alert?.once ?? true)
  const editing = !!alert?.id

  const save = () => {
    const v = Number(value)
    if (condition !== 'macd_cross_up' && condition !== 'macd_cross_down' && !isFinite(v)) return toast('Enter a number for the value', 'error')
    useAlerts.getState().upsert({ id: alert?.id, key, timeframe: tf, condition, value: v, length: Number(length) || 14, message, once, active: true })
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    toast(editing ? 'Alert updated' : 'Alert created', 'success')
    close()
  }

  const valueLabel = isPriceCondition(condition) ? 'Price' : condition.startsWith('rsi') ? 'RSI level' : condition.startsWith('price_cross') ? 'MA length' : null

  return (
    <Modal
      title={editing ? 'Edit alert' : `Create alert on ${parseKey(key).symbol}`}
      onClose={close}
      width={460}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button primary onClick={save}>{editing ? 'Save' : 'Create'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[13px]">
        <div className="flex items-center justify-between">
          <span className="text-tv-muted">Symbol</span>
          <span>
            {parseKey(key).symbol} · {EXCHANGE_LABEL[parseKey(key).exchange]}
            {!isLiveKey(key) && <span className="ml-1 text-[11px] font-bold text-tv-orange">DEMO DATA</span>}
          </span>
        </div>
        <label className="flex items-center justify-between gap-4">
          Condition
          <select
            className="tf-input w-[250px]"
            value={condition}
            onChange={(e) => {
              const c = e.target.value as AlertCondition
              setCondition(c)
              setValue(String(defaultValue(c)))
            }}
          >
            {(Object.keys(CONDITION_LABEL) as AlertCondition[]).map((c) => (
              <option key={c} value={c}>{CONDITION_LABEL[c]}</option>
            ))}
          </select>
        </label>
        {valueLabel && (
          <label className="flex items-center justify-between gap-4">
            {valueLabel}
            <input className="tf-input tabular w-[250px] text-right" type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
        )}
        {condition.startsWith('rsi') && (
          <label className="flex items-center justify-between gap-4">
            RSI length
            <input className="tf-input tabular w-[250px] text-right" type="number" value={length} onChange={(e) => setLength(e.target.value)} />
          </label>
        )}
        <label className="flex items-center justify-between gap-4">
          Interval
          <select className="tf-input w-[250px]" value={tf} onChange={(e) => setTf(e.target.value as typeof tf)}>
            {TIMEFRAMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <div className="flex items-center justify-between gap-4">
          Trigger
          <div className="flex w-[250px] gap-1">
            <button type="button" onClick={() => setOnce(true)} className={`h-8 flex-1 rounded ${once ? 'bg-tv-active' : 'border border-tv-border text-tv-muted'}`}>Only once</button>
            <button type="button" onClick={() => setOnce(false)} className={`h-8 flex-1 rounded ${!once ? 'bg-tv-active' : 'border border-tv-border text-tv-muted'}`}>Once per bar</button>
          </div>
        </div>
        <label className="flex flex-col gap-1">
          Message
          <textarea className="tf-input min-h-[60px] resize-y" value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={`${parseKey(key).symbol} ${CONDITION_LABEL[condition]}`} />
        </label>
        <div className="text-[11px] text-tv-muted">
          Alerts run in this browser while Tickframe is open, and notify with a toast, a sound and a desktop notification when allowed.
        </div>
      </div>
    </Modal>
  )
}
