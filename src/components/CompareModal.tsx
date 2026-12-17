import React from 'react';
import { X } from 'lucide-react';
import type { Currency, Device } from '../types/device';
import { formatMoney } from '../services/currencyService';
import { VerdictPill } from './DeviceViews';

export function CompareModal({ devices, initial, onClose, currency }: { devices: Device[]; initial: Device; onClose: () => void; currency: Currency }) {
  const [left, setLeft] = React.useState(initial.id);
  const [right, setRight] = React.useState(devices.find((device) => device.id !== initial.id)?.id ?? initial.id);
  const first = devices.find((device) => device.id === left)!;
  const second = devices.find((device) => device.id === right)!;
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="compare-modal"><div className="modal-head"><div><span className="eyebrow">DECISIÓN RÁPIDA</span><h2>¿Cuál me conviene más?</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X /></button></div>
      <div className="compare-selects"><label>Teléfono A<select value={left} onChange={(event) => setLeft(event.target.value)}>{devices.map((device) => <option key={device.id} value={device.id}>{device.brand} {device.model}</option>)}</select></label><label>Teléfono B<select value={right} onChange={(event) => setRight(event.target.value)}>{devices.map((device) => <option key={device.id} value={device.id}>{device.brand} {device.model}</option>)}</select></label></div>
      <div className="compare-columns">{[first, second].map((device, index) => <div className="compare-device" key={device.id}><span className="compare-letter">0{index + 1}</span><h3>{device.model}</h3><VerdictPill device={device} /><strong className="compare-price">{device.pricingKnown === false ? 'Sin precio' : formatMoney(device.pricing.currentNewUsd, currency)}{device.pricingKnown !== false && <small> nuevo</small>}</strong><div className="compare-facts"><p><span>Precio justo</span><b>{device.pricingKnown === false ? 'Por validar' : formatMoney(device.pricing.fairPriceMaxUsd, currency)}</b></p><p><span>Soporte de sistema</span><b>{device.supportKnown === false ? 'Sin dato' : `hasta ${device.support.osUpdatesUntil}`}</b></p><p><span>Seguridad</span><b>{device.supportKnown === false ? 'Sin dato' : `hasta ${device.support.securityUpdatesUntil}`}</b></p><p><span>Calidad precio</span><b>{device.scoresKnown === false ? 'Pendiente' : `${device.scores.valueForMoney}/10`}</b></p></div></div>)}</div>
      <p className="compare-footnote">Estimaciones de soporte y precios orientativos para 2026. Revisa garantía y estado de batería al comprar usado.</p>
    </div>
  </div>;
}
