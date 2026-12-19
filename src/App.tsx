import React from 'react';
import { ArrowRight, Check, ChevronDown, GitCompareArrows, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { DeviceCard, DeviceDetail, VerdictPill } from './components/DeviceViews';
import { CompareModal } from './components/CompareModal';
import { EditorialEditor } from './components/EditorialEditor';
import { fetchPublishedReviews, loadEditorialPage, loadReviews } from './services/editorialService';
import { getDeviceCatalog, getDeviceWithLiveData, getEditorialDevices, getEditorialPage, type DeviceCatalogResult } from './services/deviceService';
import { RATE_AS_OF, USD_TO_DOP_RATE } from './services/currencyService';
import type { Currency, Device, DeviceCategory, VerdictStatus } from './types/device';
import './styles.css';

type Filter = 'Todos' | 'Recomendados' | 'Calidad-precio' | 'Evitar';
const editorialDevices = getEditorialDevices();

export default function App() {
  const [devices, setDevices] = React.useState<Device[]>(editorialDevices);
  const [catalog, setCatalog] = React.useState<DeviceCatalogResult>(getEditorialPage());
  const [page, setPage] = React.useState(1);
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('Todos');
  const [category, setCategory] = React.useState('Todas las categorías');
  const [compare, setCompare] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [reviewRevision, setReviewRevision] = React.useState(0);
  const [editorialCatalog, setEditorialCatalog] = React.useState<DeviceCatalogResult | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [deviceSync, setDeviceSync] = React.useState<'idle' | 'loading' | 'mobileapi' | 'api_key_missing' | 'api_error' | 'no_match'>('idle');
  const [currency, setCurrency] = React.useState<Currency>(() => {
    try { return localStorage.getItem('vale-currency') === 'USD' ? 'USD' : 'DOP'; } catch { return 'DOP'; }
  });

  const editorialMode = filter !== 'Todos' || category !== 'Todas las categorías';
  React.useEffect(() => {
    const controller = new AbortController();
    loadReviews(editorialDevices, controller.signal).then((reviewed) => {
      if (controller.signal.aborted) return;
      const overrides = new Map(reviewed.filter((device) => device.review).map((device) => [device.id, device]));
      setDevices((previous) => previous.map((device) => overrides.get(device.id) ?? device));
    });
    return () => controller.abort();
  }, []);
  React.useEffect(() => {
    if (!editorialMode) return;
    const controller = new AbortController();
    const status: VerdictStatus | '' = filter === 'Recomendados' ? 'buy' : filter === 'Evitar' ? 'avoid' : '';
    const selectedCategory = category === 'Todas las categorías' ? '' : category as DeviceCategory;
    setLoading(true);
    loadEditorialPage(page, query, status, selectedCategory, filter === 'Calidad-precio', controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setEditorialCatalog({ ...result, page, pageSize: 20, source: 'local', hasPrevious: page > 1 });
      setDevices((previous) => {
        const merged = new Map(previous.map((device) => [device.id, device]));
        result.devices.forEach((device) => merged.set(device.id, device));
        return [...merged.values()];
      });
    }).catch(() => {
      if (!controller.signal.aborted) setEditorialCatalog(null);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [editorialMode, filter, category, page, query, reviewRevision]);
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const value = search.trim().replace(/\s+/g, ' ');
      setQuery(value.length >= 2 ? value : '');
      setPage(1);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [search]);
  React.useEffect(() => {
    if (editorialMode) return;
    const controller = new AbortController();
    setLoading(true);
    getDeviceCatalog(page, query, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setCatalog(result);
      setDevices((previous) => {
        const merged = new Map(previous.map((device) => [device.id, device]));
        result.devices.forEach((device) => merged.set(device.id, device));
        return [...merged.values()];
      });
    }).catch(() => { /* Una búsqueda reemplazada se cancela. */ }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [page, query, editorialMode]);
  React.useEffect(() => {
    if (!selected || devices.length === 0) return;
    let active = true;
    setDeviceSync('loading');
    getDeviceWithLiveData(selected, devices).then((result) => {
      if (!active || !result) return;
      setDevices((currentDevices) => currentDevices.map((device) => device.id === selected ? result.device : device));
      setDeviceSync(result.source === 'mobileapi' ? 'mobileapi' : result.reason ?? 'no_match');
    });
    return () => { active = false; };
  }, [selected]);
  React.useEffect(() => { try { localStorage.setItem('vale-currency', currency); } catch { /* La app sigue funcionando si el almacenamiento está bloqueado. */ } }, [currency]);

  const current = devices.find((device) => device.id === selected);
  React.useEffect(() => {
    if (!current) return;
    const missing = current.verdict.alternatives.filter((alternative) => !devices.some((device) => device.id === alternative.id)).map((alternative) => alternative.id);
    if (!missing.length) return;
    const controller = new AbortController();
    fetchPublishedReviews(missing, controller.signal).then((reviews) => {
      if (controller.signal.aborted || !reviews.length) return;
      setDevices((previous) => [...previous, ...reviews.filter((review) => !previous.some((device) => device.id === review.id))]);
    });
    return () => controller.abort();
  }, [current?.verdict]);
  const editorialSubset = devices.filter((device) => {
    const byFilter = filter === 'Todos'
      || (filter === 'Recomendados' && device.verdict.status === 'buy')
      || (filter === 'Calidad-precio' && device.scores.valueForMoney >= 9)
      || (filter === 'Evitar' && device.verdict.status === 'avoid');
    return device.pricingKnown !== false && byFilter && (category === 'Todas las categorías' || device.category === category);
  });
  const visible = editorialMode ? editorialCatalog ?? getEditorialPage(page, query, 20, editorialSubset) : catalog;
  const suggestions = query && page === 1 && !loading && query === search.trim().replace(/\s+/g, ' ') ? visible.devices.slice(0, 5) : [];
  const catalogNote = loading ? 'Consultando MobileAPI…'
    : editorialMode ? 'Filtros aplicados al catálogo editorial'
    : visible.source === 'mobileapi' ? 'Catálogo de MobileAPI · resultados por página'
    : visible.reason === 'rate_limited' ? 'MobileAPI alcanzó su límite · mostrando el catálogo editorial'
    : 'Mostrando el catálogo local · revisa la conexión de MobileAPI';
  const popular = [...devices].sort((a, b) => (b.weeklyInterest ?? 0) - (a.weeklyInterest ?? 0)).slice(0, 4);
  const pick = (id: string) => { setSelected(id); setSearchOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const showResults = () => { setSearchOpen(false); document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' }); };
  const onReviewSaved = (reviewed: Device) => {
    setDevices((previous) => previous.map((device) => device.id === reviewed.id ? reviewed : device));
    setCatalog((previous) => ({ ...previous, devices: previous.devices.map((device) => device.id === reviewed.id ? reviewed : device) }));
    setReviewRevision((value) => value + 1);
    setEditing(false);
  };

  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-right">
        <span className="year-chip"><i /> Guía de compra · 2026</span>
        <div className="currency-switch" aria-label="Moneda de visualización">
          <button className={currency === 'DOP' ? 'active' : ''} onClick={() => setCurrency('DOP')} aria-pressed={currency === 'DOP'}>RD$</button>
          <button className={currency === 'USD' ? 'active' : ''} onClick={() => setCurrency('USD')} aria-pressed={currency === 'USD'}>US$</button>
        </div>
        <button className="top-compare" onClick={() => setCompare(true)}><GitCompareArrows size={16} /> Comparar</button>
      </div>
    </header>

    {current ? <main className="content detail-content"><DeviceDetail device={current} devices={devices} currency={currency} syncStatus={deviceSync} onSelect={pick} onCompare={() => setCompare(true)} onEdit={() => setEditing(true)} /></main> : <>
      <main>
        <section className="hero"><div className="hero-glow" /><div className="hero-inner">
          <div className="hero-kicker"><Sparkles size={14} /> COMPRA CON CONFIANZA</div>
          <h1>¿Vale la pena comprar<br /><span>este celular hoy?</span></h1>
          <p className="hero-subtitle">Opiniones claras, precios justos y mejores alternativas.<br className="desktop-break" /> Encuentra el teléfono que sí vale tu dinero.</p>
          <div className="search-wrap"><Search size={20} /><input value={search} maxLength={80} onFocus={() => setSearchOpen(true)} onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === 'Enter') showResults(); if (event.key === 'Escape') setSearchOpen(false); }} placeholder="Busca una marca, modelo o año..." aria-label="Buscar celular" />
            {search && <button className="clear-search" onClick={() => setSearch('')} aria-label="Limpiar búsqueda"><X size={16} /></button>}<button className="search-button" onClick={showResults}>Buscar <ArrowRight size={16} /></button>
            {searchOpen && suggestions.length > 0 && <div className="suggestions">{suggestions.map((device) => <button key={device.id} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(device.id)}><span className="suggestion-icon"><Search size={15} /></span><span><b>{device.brand} {device.model}</b><small>{device.releaseYear} · {device.category}</small></span><VerdictPill device={device} /></button>)}</div>}
          </div>
          <div className="hero-trust"><span><Check size={13} /> Sin tecnicismos</span><span><Check size={13} /> Precios orientativos</span><span><Check size={13} /> Actualizado para 2026</span></div>
          <div className="exchange-note">1 USD ≈ RD${USD_TO_DOP_RATE.toFixed(2)} · <a href="https://valuta.exchange/usd-to-dop" target="_blank" rel="noreferrer">tasa referencial del {RATE_AS_OF}</a></div>
        </div></section>

        <section className="content popular-section"><div className="section-heading popular-heading"><div><span className="eyebrow"><i className="live-dot" /> LO QUE TODOS ESTÁN MIRANDO</span><h2>Los más consultados <span>de la semana</span></h2></div><button className="text-link" onClick={() => { setFilter('Todos'); document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' }); }}>Ver catálogo completo <ArrowRight size={15} /></button></div>
          <div className="popular-grid">{popular.map((device) => <DeviceCard key={device.id} device={device} currency={currency} onSelect={pick} featured />)}</div>
        </section>

        <section id="catalogo" className="content catalog-section">
          <div className="section-heading catalog-heading">
            <div><span className="eyebrow">ELIGE CON CABEZA</span><h2>Encuentra tu próximo celular</h2>
              <p className={`catalog-source-note ${loading ? 'loading' : editorialMode ? 'local' : visible.source}`}><i />{catalogNote}</p>
            </div>
            <span className="catalog-count">{visible.total !== null ? `${visible.total.toLocaleString('es-DO')} modelos` : `${visible.devices.length} en esta página`}</span>
          </div>
          <div className="filters"><div className="filter-pills">{(['Todos', 'Recomendados', 'Calidad-precio', 'Evitar'] as Filter[]).map((option) => <button key={option} className={filter === option ? 'active' : ''} onClick={() => { setFilter(option); setPage(1); }}>{option === 'Recomendados' && <span className="mini-dot green" />}{option === 'Calidad-precio' && <span className="mini-dot amber" />}{option === 'Evitar' && <span className="mini-dot red" />}{option}</button>)}</div>
            <label className="category-select"><SlidersHorizontal size={15} /><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option>Todas las categorías</option><option>Gama alta</option><option>Gama media</option><option>Económico</option><option>Por clasificar</option></select><ChevronDown size={14} /></label>
          </div>
          {loading ? <div className="loading-state">Cargando teléfonos…</div> : visible.devices.length ? <div className="catalog-grid">{visible.devices.map((device) => <DeviceCard key={device.id} device={device} currency={currency} onSelect={pick} />)}</div> : <div className="empty-state"><Search size={28} /><h3>No encontramos teléfonos en esta página</h3><p>Prueba otra búsqueda o avanza si hay más páginas.</p><button onClick={() => { setSearch(''); setFilter('Todos'); setCategory('Todas las categorías'); setPage(1); }}>Limpiar búsqueda</button></div>}
          {!loading && (visible.hasPrevious || visible.hasNext) && <nav className="catalog-pagination" aria-label="Páginas del catálogo">
            <button disabled={!visible.hasPrevious} onClick={() => setPage((value) => Math.max(1, value - 1))}>Anterior</button>
            <span aria-live="polite">Página {page}</span>
            <button disabled={!visible.hasNext} onClick={() => setPage((value) => value + 1)}>Siguiente</button>
          </nav>}
        </section>
      </main>
      <footer className="footer"><div className="footer-inner"><a className="brand-mark" href="#"><span className="brand-icon">V</span><span>¿Vale la pena <b>hoy?</b></span></a><span>Precios de referencia en USD y RD$ · La conversión no representa una cotización de venta.</span><span>Hecho para comprar mejor <span className="heart">♥</span></span></div></footer>
    </>}
    {compare && devices.length > 1 && <CompareModal devices={devices} initial={current ?? popular[0]} currency={currency} onClose={() => setCompare(false)} />}
    {editing && current && <EditorialEditor device={current} devices={devices} currency={currency} onClose={() => setEditing(false)} onSaved={onReviewSaved} />}
  </div>;
}

