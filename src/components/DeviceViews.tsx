import React from 'react';
import { ArrowUpRight, Battery, Camera, Cpu, Gamepad2, Heart, ShieldCheck, Smartphone } from 'lucide-react';
import { formatMoney } from '../services/currencyService';
import type { Currency, Device, VerdictStatus } from '../types/device';

export const statusTone: Record<VerdictStatus, string> = { buy: 'emerald', depends: 'amber', avoid: 'rose' };
export const statusIcon: Record<VerdictStatus, string> = { buy: '🟢', depends: '🟡', avoid: '🔴' };

export function VerdictPill({ device }: { device: Device }) {
  return <span className={`verdict-pill ${statusTone[device.verdict.status]}`}><i />{device.verdict.badge}</span>;
}

function DevicePhoto({ device, className = '' }: { device: Device; className?: string }) {
  return <div className={`device-photo ${className}`}>
    <Smartphone className="device-photo-fallback" size={38} strokeWidth={1.3} />
    {device.imageUrl && <img src={device.imageUrl} alt={`${device.brand} ${device.model}`} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
  </div>;
}

export function DeviceCard({ device, onSelect, featured = false, currency }: { device: Device; onSelect: (id: string) => void; featured?: boolean; currency: Currency }) {
  return <button onClick={() => onSelect(device.id)} className={`device-card ${featured ? 'featured-card' : ''}`}>
    <div className="card-art"><DevicePhoto device={device} /><span>{device.brand}</span></div>
    <div className="card-content">
      <div className="card-title"><div><small>{device.brand} · {device.releaseYear || 'Año sin dato'}</small><h3>{device.model}</h3></div><ArrowUpRight size={17} /></div>
      <VerdictPill device={device} />
      <div className="card-price"><span>Precio justo</span><strong>{device.pricingKnown === false ? 'Por validar' : formatMoney(device.pricing.fairPriceMaxUsd, currency)}</strong></div>
    </div>
  </button>;
}

const scoreLabels = { dailyUse: 'Uso diario', gaming: 'Gaming', cameras: 'Cámaras', batteryLife: 'Batería' } as const;
type SyncStatus = 'idle' | 'loading' | 'mobileapi' | 'api_key_missing' | 'api_error' | 'no_match';

export function DeviceDetail({ device, devices, onSelect, onCompare, onEdit, currency, syncStatus }: { device: Device; devices: Device[]; onSelect: (id: string) => void; onCompare: () => void; onEdit: () => void; currency: Currency; syncStatus: SyncStatus }) {
  const alternatives = device.verdict.alternatives.map((alternative) => ({ ...alternative, device: devices.find((item) => item.id === alternative.id) })).filter((item) => item.device);
  const profiles = [{ key: 'dailyUse', label: 'Uso diario', Icon: Heart }, { key: 'gaming', label: 'Gaming', Icon: Gamepad2 }, { key: 'cameras', label: 'Cámaras', Icon: Camera }, { key: 'batteryLife', label: 'Batería', Icon: Battery }] as const;
  const [profile, setProfile] = React.useState<(typeof profiles)[number]['key']>('dailyUse');
  const score = device.scores[profile];
  const profileMessage = score >= 9 ? `Excelente opción para ${scoreLabels[profile].toLowerCase()}.` : score >= 7 ? `Cumple bien para ${scoreLabels[profile].toLowerCase()}, con algún compromiso.` : `Hay opciones más adecuadas para ${scoreLabels[profile].toLowerCase()}.`;

  return <section className="detail-view">
    <div className="detail-actions"><button className="back-link" onClick={() => onSelect('')}>← Volver al catálogo</button><button className="back-link" onClick={onEdit}>Panel editorial</button></div>
    <div className={`verdict-banner ${statusTone[device.verdict.status]}`}>
      <DevicePhoto device={device} className="device-photo-detail" />
      <div className="verdict-copy"><VerdictPill device={device} /><h2>{device.verdict.headline}</h2><p>{device.brand} {device.model}{device.releaseYear ? ` · lanzado en ${device.releaseYear}` : ''}</p></div>
      <div className="banner-price"><span>Precio máximo justo</span><strong>{device.pricingKnown === false ? '—' : formatMoney(device.pricing.fairPriceMaxUsd, currency)}</strong><small>{device.pricingKnown === false ? 'Precio local no verificado' : 'nuevo o reacondicionado verificado'}</small></div>
    </div>
    <div className={`source-note ${syncStatus}`}><i />{syncStatus === 'loading' ? 'Consultando ficha técnica e imagen en MobileAPI…' : syncStatus === 'mobileapi' ? 'Ficha técnica e imagen de MobileAPI. Precios, soporte y veredicto editorial se validan por separado.' : syncStatus === 'api_key_missing' ? 'Usando el catálogo local. Configura MOBILEAPI_API_KEY en .env para conectar MobileAPI.' : syncStatus === 'api_error' ? 'MobileAPI no respondió; mostramos los datos locales.' : syncStatus === 'no_match' ? 'No encontramos una coincidencia segura en MobileAPI; mostramos los datos locales.' : 'Datos de referencia del catálogo local.'}</div>
    {device.review && <div className="source-note mobileapi"><i /><span>Revisión editorial del {device.review.reviewedAt} · <a href={device.review.priceSource} target="_blank" rel="noreferrer">Fuente de precios</a> · <a href={device.review.supportSource} target="_blank" rel="noreferrer">Fuente de soporte</a></span></div>}
    {device.supportKnown !== false && device.support.securityUpdatesUntil <= 2026 && <div className="security-alert"><ShieldCheck size={18} /><span>Alerta: Soporte de seguridad por finalizar o finalizado. Último año estimado: {device.support.securityUpdatesUntil}.</span></div>}

    <div className="detail-grid"><div className="detail-main">
      {device.scoresKnown === false ? <section className="panel profile-panel"><span className="eyebrow">EVALUACIÓN EDITORIAL</span><h3>Pendiente de análisis</h3><p className="price-note">Aún no hay puntuaciones confiables para este modelo.</p></section> : <section className="panel profile-panel"><div className="section-heading"><div><span className="eyebrow">A TU MANERA</span><h3>¿Para qué lo necesitas?</h3></div><span className="score-number">{score}<small>/10</small></span></div>
        <div className="profile-tabs">{profiles.map(({ key, label, Icon }) => <button className={profile === key ? 'active' : ''} onClick={() => setProfile(key)} key={key}><Icon size={16} />{label}</button>)}</div>
        <div className="profile-result"><div className="score-track"><i style={{ width: `${score * 10}%` }} /></div><p>{profileMessage}</p></div>
      </section>}
      {device.pricingKnown === false ? <section className="panel price-panel"><div className="section-heading"><div><span className="eyebrow">PRECIO EN RD</span><h3>Precio pendiente de validar</h3></div></div><p className="price-note">MobileAPI aporta la ficha técnica, pero no tenemos un precio local confirmado para este teléfono.</p></section> : <section className="panel price-panel"><div className="section-heading"><div><span className="eyebrow">TERMÓMETRO DE PRECIO</span><h3>¿Cuánto deberías pagar?</h3></div></div>
        <div className="price-chart">{[['Lanzamiento', device.pricing.launchPriceUsd, 'launch'], ['Nuevo hoy', device.pricing.currentNewUsd, 'new'], ['Reacondicionado', device.pricing.currentRefurbishedUsd, 'refurb'], ['Precio justo', device.pricing.fairPriceMaxUsd, 'fair']].map(([label, value, key]) => <div className="price-row" key={String(key)}><span>{label}</span><div className="price-track"><i className={String(key)} style={{ width: `${Math.max(12, Number(value) / Math.max(device.pricing.launchPriceUsd, 1) * 100)}%` }} /></div><strong>{formatMoney(Number(value), currency)}</strong></div>)}</div>
        <p className="price-note">La conversión a pesos usa una tasa orientativa fija. El precio de tienda puede variar según el comercio, impuestos y disponibilidad.</p>
      </section>}
      <section className="panel"><div className="section-heading"><div><span className="eyebrow">SIN RODEOS</span><h3>Lo bueno y lo no tan bueno</h3></div></div><div className="pros-cons"><div><h4>✓ Lo que nos gusta</h4>{device.verdict.pros.map((item) => <p key={item}>＋ {item}</p>)}</div><div><h4>! Ten en cuenta</h4>{device.verdict.cons.map((item) => <p key={item}>− {item}</p>)}</div></div></section>
    </div>
    <aside className="detail-side">
      <section className="panel specs-panel"><div className="section-heading"><div><span className="eyebrow">EN POCAS PALABRAS</span><h3>Lo esencial</h3></div></div><div className="spec-list"><p><Smartphone size={16} /><span>Pantalla</span><b>{device.specsSummary.screen}</b></p><p><Cpu size={16} /><span>Procesador</span><b>{device.specsSummary.processor}</b></p><p><span className="ram-icon">RAM</span><span>Memoria</span><b>{device.specsSummary.ram}</b></p><p><Battery size={16} /><span>Batería</span><b>{device.specsSummary.battery}</b></p></div><div className="support-box"><ShieldCheck size={17} /><div><b>Actualizaciones</b><span>{device.supportKnown === false ? 'Sin dato oficial' : `Hasta ${device.support.osUpdatesUntil} · Seguridad ${device.support.securityUpdatesUntil}`}</span></div></div></section>
      <section className="panel alternatives-panel"><div className="section-heading"><div><span className="eyebrow">ELECCIÓN INTELIGENTE</span><h3>También mira estos</h3></div></div>{alternatives.length ? alternatives.map((alternative) => <button className="alternative" onClick={() => onSelect(alternative.device!.id)} key={alternative.id}><div><b>{alternative.name}</b><span>{alternative.reason}</span></div><ArrowUpRight size={17} /></button>) : <p className="price-note">Las alternativas se agregan cuando tengamos evaluación editorial para este modelo.</p>}<button onClick={onCompare} className="compare-cta">Comparar teléfonos <ArrowUpRight size={15} /></button></section>
    </aside></div>
  </section>;
}
