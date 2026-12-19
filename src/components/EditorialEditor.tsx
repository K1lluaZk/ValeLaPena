import React from 'react';
import { Plus, X } from 'lucide-react';
import type { Currency, Device, DeviceCategory, VerdictStatus } from '../types/device';
import { USD_TO_DOP_RATE } from '../services/currencyService';
import { saveReview } from '../services/editorialService';

const priceFields = [
  ['launchPriceUsd', 'Lanzamiento'], ['currentNewUsd', 'Nuevo hoy'],
  ['currentRefurbishedUsd', 'Reacondicionado'], ['fairPriceMaxUsd', 'Precio máximo justo'],
] as const;
const scoreFields = [
  ['dailyUse', 'Uso diario'], ['gaming', 'Gaming'], ['cameras', 'Cámaras'],
  ['batteryLife', 'Batería'], ['valueForMoney', 'Calidad precio'],
] as const;
const categories: DeviceCategory[] = ['Gama alta', 'Gama media', 'Económico', 'Por clasificar'];
const statusLabels: Record<VerdictStatus, string> = { buy: 'Compra recomendada', depends: 'Solo en oferta', avoid: 'No recomendado hoy' };

function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo' }).format(new Date());
}

export function EditorialEditor({ device, devices, currency, onClose, onSaved }: {
  device: Device; devices: Device[]; currency: Currency; onClose: () => void; onSaved: (device: Device) => void;
}) {
  const [draft, setDraft] = React.useState<Device>(() => ({
    ...device,
    verdict: { ...device.verdict, headline: device.scoresKnown === false ? '' : device.verdict.headline,
      pros: device.scoresKnown === false ? [] : device.verdict.pros,
      cons: device.scoresKnown === false ? [] : device.verdict.cons },
    review: device.review ?? { reviewedAt: today(), priceSource: '', supportSource: '' },
  }));
  const [displayCurrency, setDisplayCurrency] = React.useState(currency);
  const [pros, setPros] = React.useState(draft.verdict.pros.join('\n'));
  const [cons, setCons] = React.useState(draft.verdict.cons.join('\n'));
  const [token, setToken] = React.useState('');
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose, saving]);

  const setReview = (key: 'reviewedAt' | 'priceSource' | 'supportSource', value: string) =>
    setDraft((previous) => ({ ...previous, review: { ...previous.review!, [key]: value } }));
  const priceValue = (usd: number) => usd ? Math.round(usd * (displayCurrency === 'DOP' ? USD_TO_DOP_RATE : 1) * 100) / 100 : '';
  const updatePrice = (key: typeof priceFields[number][0], value: string) => {
    const usd = Number(value) / (displayCurrency === 'DOP' ? USD_TO_DOP_RATE : 1);
    setDraft((previous) => ({ ...previous, pricing: { ...previous.pricing, [key]: usd } }));
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const lines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);
    try {
      const saved = await saveReview({ ...draft, verdict: { ...draft.verdict, pros: lines(pros), cons: lines(cons) } }, token);
      onSaved(saved);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      setError(code === 'unauthorized' ? 'La clave editorial no es válida.'
        : code === 'admin_not_configured' ? 'El servidor no tiene configurada la clave editorial.'
        : code === 'storage_not_configured' || code === 'storage_error' ? 'El almacenamiento editorial no está disponible.'
        : code === 'invalid_review' ? 'Revisa los campos, las fuentes y la fecha de revisión.'
        : 'No se pudo guardar la evaluación.');
    } finally { setSaving(false); }
  };
  const alternatives = draft.verdict.alternatives;
  const eligibleAlternatives = devices.filter((item) => item.pricingKnown !== false && item.id !== device.id);
  const updateAlternatives = (value: typeof alternatives) =>
    setDraft((previous) => ({ ...previous, verdict: { ...previous.verdict, alternatives: value } }));

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <div className="modal-head"><div><span className="eyebrow">PANEL EDITORIAL</span><h2 id="editor-title">{device.brand} {device.model}</h2></div>
        <button className="icon-button" onClick={onClose} disabled={saving} aria-label="Cerrar panel"><X /></button></div>
      <form onSubmit={submit}>
        <p className="editor-help">La evaluación publicada será visible para todos los usuarios.</p>
        <fieldset><legend>Precios</legend>
          <label>Moneda de entrada<select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as Currency)}><option value="DOP">RD$</option><option value="USD">US$</option></select></label>
          {displayCurrency === 'DOP' && <p className="editor-help">Conversión de referencia de RD$ {USD_TO_DOP_RATE} por US$ 1.</p>}
          <div className="editor-grid">{priceFields.map(([key, label]) => <label key={key}>{label}<input required type="number" min="0.01" step="any" value={priceValue(draft.pricing[key])} onChange={(event) => updatePrice(key, event.target.value)} /></label>)}</div>
          <label>Fuente de precios<input required type="url" placeholder="https://tienda.do/..." value={draft.review?.priceSource ?? ''} onChange={(event) => setReview('priceSource', event.target.value)} /></label>
        </fieldset>
        <fieldset><legend>Soporte</legend><div className="editor-grid">
          {(['osUpdatesUntil', 'securityUpdatesUntil'] as const).map((key) => <label key={key}>{key === 'osUpdatesUntil' ? 'Sistema hasta' : 'Seguridad hasta'}<input required type="number" min="2000" max="2100" value={draft.support[key] || ''} onChange={(event) => setDraft((previous) => ({ ...previous, support: { ...previous.support, [key]: Number(event.target.value) } }))} /></label>)}
        </div><label className="editor-check"><input type="checkbox" checked={Boolean(draft.support.has5G)} onChange={(event) => setDraft((previous) => ({ ...previous, support: { ...previous.support, has5G: event.target.checked } }))} /> Tiene 5G</label>
          <label>Fuente oficial de soporte<input required type="url" placeholder="https://fabricante.com/..." value={draft.review?.supportSource ?? ''} onChange={(event) => setReview('supportSource', event.target.value)} /></label>
        </fieldset>
        <fieldset><legend>Evaluación</legend><div className="editor-grid">
          {scoreFields.map(([key, label]) => <label key={key}>{label} (1 a 10)<input required type="number" min="1" max="10" step="1" value={draft.scores[key] || ''} onChange={(event) => setDraft((previous) => ({ ...previous, scores: { ...previous.scores, [key]: Number(event.target.value) } }))} /></label>)}
          <label>Categoría<select value={draft.category} onChange={(event) => setDraft((previous) => ({ ...previous, category: event.target.value as DeviceCategory }))}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Veredicto<select value={draft.verdict.status} onChange={(event) => setDraft((previous) => ({ ...previous, verdict: { ...previous.verdict, status: event.target.value as VerdictStatus } }))}>{Object.entries(statusLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
          <label>Fecha de revisión<input required type="date" max={today()} value={draft.review?.reviewedAt ?? ''} onChange={(event) => setReview('reviewedAt', event.target.value)} /></label>
        </div>
          <label>Motivo del veredicto<textarea required maxLength={300} value={draft.verdict.headline} onChange={(event) => setDraft((previous) => ({ ...previous, verdict: { ...previous.verdict, headline: event.target.value } }))} /></label>
          <div className="editor-grid"><label>Ventajas, una por línea<textarea required maxLength={1600} value={pros} onChange={(event) => setPros(event.target.value)} /></label><label>Desventajas, una por línea<textarea required maxLength={1600} value={cons} onChange={(event) => setCons(event.target.value)} /></label></div>
          <div className="editor-alternatives"><b>Alternativas</b>
            {alternatives.map((alternative, index) => <div className="editor-alternative" key={index}>
              <select aria-label="Teléfono alternativo" value={alternative.id} onChange={(event) => {
                const selected = devices.find((item) => item.id === event.target.value);
                if (selected) updateAlternatives(alternatives.map((item, i) => i === index ? { ...item, id: selected.id, name: selected.brand + ' ' + selected.model } : item));
              }}><option value={alternative.id}>{alternative.name}</option>{eligibleAlternatives.filter((item) => item.id !== alternative.id && !alternatives.some((alt) => alt.id === item.id)).map((item) => <option key={item.id} value={item.id}>{item.brand} {item.model}</option>)}</select>
              <input required aria-label="Motivo de alternativa" placeholder="Por qué conviene" value={alternative.reason} onChange={(event) => updateAlternatives(alternatives.map((item, i) => i === index ? { ...item, reason: event.target.value } : item))} />
              <button type="button" className="icon-button" aria-label="Quitar alternativa" onClick={() => updateAlternatives(alternatives.filter((_, i) => i !== index))}><X /></button>
            </div>)}
            {alternatives.length < 3 && <button type="button" className="editor-secondary" onClick={() => {
              const next = eligibleAlternatives.find((item) => !alternatives.some((alt) => alt.id === item.id));
              if (next) updateAlternatives([...alternatives, { id: next.id, name: next.brand + ' ' + next.model, reason: '' }]);
            }}><Plus size={15} /> Añadir alternativa</button>}
          </div>
        </fieldset>
        <label>Clave editorial<input required type="password" minLength={24} autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} /></label>
        {error && <p className="editor-error" role="alert">{error}</p>}
        <div className="editor-footer"><button type="button" className="editor-secondary" onClick={onClose} disabled={saving}>Cancelar</button><button className="editor-primary" disabled={saving}>{saving ? 'Guardando…' : 'Publicar evaluación'}</button></div>
      </form>
    </section>
  </div>;
}
