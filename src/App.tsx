import React from 'react';
import { ArrowRight, Check, ChevronDown, GitCompareArrows, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { DeviceCard, DeviceDetail, VerdictPill } from './components/DeviceViews';
import { CompareModal } from './components/CompareModal';
import { getDeviceCatalog, getDeviceWithLiveData } from './services/deviceService';
import { RATE_AS_OF, USD_TO_DOP_RATE } from './services/currencyService';
import type { Currency, Device } from './types/device';
import './styles.css';

type Filter = 'Todos' | 'Recomendados' | 'Calidad-precio' | 'Evitar';

export default function App() {
  const [devices, setDevices] = React.useState<Device[]>([]);
  const [selected, setSelected] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('Todos');
  const [category, setCategory] = React.useState('Todas las categorías');
  const [compare, setCompare] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [deviceSync, setDeviceSync] = React.useState<'idle' | 'loading' | 'mobileapi' | 'api_key_missing' | 'api_error' | 'no_match'>('idle');
  const [catalogSource, setCatalogSource] = React.useState<'loading' | 'mobileapi' | 'local'>('loading');
  const [catalogRemoteCount, setCatalogRemoteCount] = React.useState(0);
  const [currency, setCurrency] = React.useState<Currency>(() => {
    try { return localStorage.getItem('vale-currency') === 'USD' ? 'USD' : 'DOP'; } catch { return 'DOP'; }
  });

  React.useEffect(() => {
    getDeviceCatalog().then((result) => { setDevices(result.devices); setCatalogSource(result.source); setCatalogRemoteCount(result.remoteCount ?? 0); }).finally(() => setLoading(false));
  }, []);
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
  }, [selected, devices.length]);
  React.useEffect(() => { try { localStorage.setItem('vale-currency', currency); } catch { /* La app sigue funcionando si el almacenamiento está bloqueado. */ } }, [currency]);

  const current = devices.find((device) => device.id === selected);
  const filtered = devices.filter((device) => {
    const term = search.trim().toLowerCase();
    const matches = !term || `${device.brand} ${device.model} ${device.releaseYear} ${device.category}`.toLowerCase().includes(term);
    const byFilter = filter === 'Todos'
      || (filter === 'Recomendados' && device.verdict.status === 'buy')
      || (filter === 'Calidad-precio' && device.scores.valueForMoney >= 9)
      || (filter === 'Evitar' && device.verdict.status === 'avoid');
    return matches && byFilter && (category === 'Todas las categorías' || device.category === category);
  });
  const suggestions = search.trim()
    ? devices.filter((device) => `${device.brand} ${device.model} ${device.releaseYear}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 5)
    : [];
  const popular = [...devices].sort((a, b) => (b.weeklyInterest ?? 0) - (a.weeklyInterest ?? 0)).slice(0, 4);
  const pick = (id: string) => { setSelected(id); setSearch(''); setSearchOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand-mark" href="#" onClick={(event) => { event.preventDefault(); setSelected(''); }}><span className="brand-icon">V</span><span>¿Vale la pena <b>hoy?</b></span></a>
      <div className="topbar-right">
        <span className="year-chip"><i /> Guía de compra · 2026</span>
        <div className="currency-switch" aria-label="Moneda de visualización">
          <button className={currency === 'DOP' ? 'active' : ''} onClick={() => setCurrency('DOP')} aria-pressed={currency === 'DOP'}>RD$</button>
          <button className={currency === 'USD' ? 'active' : ''} onClick={() => setCurrency('USD')} aria-pressed={currency === 'USD'}>US$</button>
        </div>
        <button className="top-compare" onClick={() => setCompare(true)}><GitCompareArrows size={16} /> Comparar</button>
      </div>
    </header>

    {current ? <main className="content detail-content"><DeviceDetail device={current} devices={devices} currency={currency} syncStatus={deviceSync} onSelect={pick} onCompare={() => setCompare(true)} /></main> : <>
      <main>
        <section className="hero"><div className="hero-glow" /><div className="hero-inner">
          <div className="hero-kicker"><Sparkles size={14} /> COMPRA CON CONFIANZA</div>
          <h1>¿Vale la pena comprar<br /><span>este celular hoy?</span></h1>
          <p className="hero-subtitle">Opiniones claras, precios justos y mejores alternativas.<br className="desktop-break" /> Encuentra el teléfono que sí vale tu dinero.</p>
          <div className="search-wrap"><Search size={20} /><input value={search} onFocus={() => setSearchOpen(true)} onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === 'Enter' && suggestions[0]) pick(suggestions[0].id); if (event.key === 'Escape') setSearchOpen(false); }} placeholder="Busca una marca, modelo o año..." aria-label="Buscar celular" />
            <kbd>⌘ K</kbd>{search && <button className="clear-search" onClick={() => setSearch('')} aria-label="Limpiar búsqueda"><X size={16} /></button>}<button className="search-button" onClick={() => suggestions[0] ? pick(suggestions[0].id) : setSearchOpen(true)}>Buscar <ArrowRight size={16} /></button>
            {searchOpen && suggestions.length > 0 && <div className="suggestions">{suggestions.map((device) => <button key={device.id} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(device.id)}><span className="suggestion-icon"><Search size={15} /></span><span><b>{device.brand} {device.model}</b><small>{device.releaseYear} · {device.category}</small></span><VerdictPill device={device} /></button>)}</div>}
          </div>
          <div className="hero-trust"><span><Check size={13} /> Sin tecnicismos</span><span><Check size={13} /> Precios orientativos</span><span><Check size={13} /> Actualizado para 2026</span></div>
          <div className="exchange-note">1 USD ≈ RD${USD_TO_DOP_RATE.toFixed(2)} · <a href="https://valuta.exchange/usd-to-dop" target="_blank" rel="noreferrer">tasa referencial del {RATE_AS_OF}</a></div>
        </div></section>

        <section className="content popular-section"><div className="section-heading popular-heading"><div><span className="eyebrow"><i className="live-dot" /> LO QUE TODOS ESTÁN MIRANDO</span><h2>Los más consultados <span>de la semana</span></h2></div><button className="text-link" onClick={() => { setFilter('Todos'); document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' }); }}>Ver catálogo completo <ArrowRight size={15} /></button></div>
          <div className="popular-grid">{popular.map((device) => <DeviceCard key={device.id} device={device} currency={currency} onSelect={pick} featured />)}</div>
        </section>

        <section id="catalogo" className="content catalog-section"><div className="section-heading catalog-heading"><div><span className="eyebrow">ELIGE CON CABEZA</span><h2>Encuentra tu próximo celular</h2><p className={`catalog-source-note ${catalogSource}`}><i />{catalogSource === 'loading' ? 'Buscando modelos actualizados…' : catalogSource === 'mobileapi' ? `${catalogRemoteCount} teléfonos consultados en MobileAPI · modelos recientes y catálogo editorial` : 'Mostrando el catálogo local · revisa la conexión de MobileAPI'}</p></div><span className="catalog-count">{filtered.length} modelos</span></div>
          <div className="filters"><div className="filter-pills">{(['Todos', 'Recomendados', 'Calidad-precio', 'Evitar'] as Filter[]).map((option) => <button key={option} className={filter === option ? 'active' : ''} onClick={() => setFilter(option)}>{option === 'Recomendados' && <span className="mini-dot green" />}{option === 'Calidad-precio' && <span className="mini-dot amber" />}{option === 'Evitar' && <span className="mini-dot red" />}{option}</button>)}</div>
            <label className="category-select"><SlidersHorizontal size={15} /><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Todas las categorías</option><option>Gama alta</option><option>Gama media</option><option>Económico</option><option>Por clasificar</option></select><ChevronDown size={14} /></label>
          </div>
          {loading ? <div className="loading-state">Cargando recomendaciones…</div> : filtered.length ? <div className="catalog-grid">{filtered.map((device) => <DeviceCard key={device.id} device={device} currency={currency} onSelect={pick} />)}</div> : <div className="empty-state"><Search size={28} /><h3>No encontramos ese teléfono</h3><p>Prueba con otra marca o quita algún filtro.</p><button onClick={() => { setSearch(''); setFilter('Todos'); setCategory('Todas las categorías'); }}>Limpiar búsqueda</button></div>}
        </section>
      </main>
      <footer className="footer"><div className="footer-inner"><a className="brand-mark" href="#"><span className="brand-icon">V</span><span>¿Vale la pena <b>hoy?</b></span></a><span>Precios de referencia en USD y RD$ · La conversión no representa una cotización de venta.</span><span>Hecho para comprar mejor <span className="heart">♥</span></span></div></footer>
    </>}
    {compare && devices.length > 1 && <CompareModal devices={devices} initial={current ?? popular[0]} currency={currency} onClose={() => setCompare(false)} />}
  </div>;
}

