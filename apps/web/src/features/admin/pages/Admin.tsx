'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import Link from 'next/link';
import Icon from '../../../shared/ui/Icon.tsx';
import { useAuth } from '../../account/index.ts';
import { useCatalog } from '../../catalog/index.ts';
import { useToast } from '../../../shared/ui/Toast.tsx';
import { api } from '../../../shared/api/client.ts';
import { inr } from '../../../shared/lib/format.ts';
import { PAYMENT_LABEL, STATUS_LABEL } from '../../../shared/lib/orderLabels.ts';
import type { Order, OrderStatus, Product } from '../../../shared/types.ts';

interface LowStockItem {
  productId: string;
  name: string;
  variant: string;
  stock: number;
}

interface AdminStats {
  revenue: number;
  orders: number;
  openOrders: number;
  customers: number;
  subscribers: number;
  lowStock: LowStockItem[];
  recent: Order[];
}

interface VariantFormRow {
  id?: string;
  label: string;
  price: number | string;
  mrp: number | string;
  stock: number | string;
}

interface ProductFormState {
  id?: string;
  name: string;
  brand: string;
  category: string;
  flavor: string;
  description: string;
  howToUse: string;
  badge: string;
  heroColor: string;
  image: string;
  thumb?: string;
  tags: string[];
  highlights: string[][];
  variants: VariantFormRow[];
}

interface Subscriber {
  email: string;
  createdAt: string;
}

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
}

const ORDER_STATUSES: OrderStatus[] = ['pending_payment', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
const emptyProduct: ProductFormState = { name: '', brand: '', category: 'protein', flavor: '', description: '', howToUse: '', badge: '', heroColor: '#1c1c1c', image: '', tags: [], highlights: [['', ''], ['', ''], ['', '']], variants: [{ label: '', price: '', mrp: '', stock: '' }] };

function Overview() {
  const [s, setS] = useState<AdminStats | null>(null);
  useEffect(() => { api<AdminStats>('/admin/stats').then(setS).catch(() => {}); }, []);
  if (!s) return <div className="skeleton" style={{ height: 300 }} />;
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div className="stat-cards">
        <div className="stat-card"><span>Revenue</span><b>{inr(s.revenue)}</b></div>
        <div className="stat-card"><span>Orders</span><b>{s.orders}</b></div>
        <div className="stat-card"><span>To fulfil</span><b>{s.openOrders}</b></div>
        <div className="stat-card"><span>Customers / subscribers</span><b>{s.customers} / {s.subscribers}</b></div>
      </div>
      <div className="grid-2" style={{ gap: 24, alignItems: 'start' }}>
        <div className="panel">
          <h3>LOW STOCK (≤ 10)</h3>
          {s.lowStock.length ? s.lowStock.map((l) => <div className="sum-row" key={l.productId + l.variant}><span>{l.name} · {l.variant}</span><b style={{ color: l.stock ? '#ffb86b' : '#ff8a8d' }}>{l.stock}</b></div>) : <p className="muted">All variants are well stocked.</p>}
        </div>
        <div className="panel">
          <h3>RECENT ORDERS</h3>
          {s.recent.length ? s.recent.map((o) => <div className="sum-row" key={o.id}><span><Link className="gold" href={`/order/${o.id}`}>{o.number}</Link> · {o.customer.name}</span><b>{inr(o.total)}</b></div>) : <p className="muted">No orders yet.</p>}
        </div>
      </div>
    </div>
  );
}

function Orders() {
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => api<Order[]>('/admin/orders').then(setOrders).catch((e) => toast(e instanceof Error ? e.message : 'Failed to load orders.', 'error')), [toast]);
  useEffect(() => { load(); }, [load]);
  const update = async (o: Order, status: OrderStatus) => {
    if (status === 'cancelled' && !window.confirm(`Cancel ${o.number}? Stock will be returned.`)) return;
    try { const r = await api<Order>(`/admin/orders/${o.id}`, { method: 'PATCH', body: { status } }); setOrders((x) => (x ? x.map((y) => (y.id === r.id ? r : y)) : x)); toast(`${o.number} → ${STATUS_LABEL[status]}`); }
    catch (e) { toast(e instanceof Error ? e.message : 'Failed to update order.', 'error'); }
  };
  if (!orders) return <div className="skeleton" style={{ height: 300 }} />;
  if (!orders.length) return <div className="panel empty"><Icon name="package" size={40} /><p className="muted">No orders yet. Place a test order from the storefront.</p></div>;
  return (
    <div className="panel table-wrap" style={{ padding: 0 }}>
      <table className="table">
        <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
        <tbody>
          {orders.map((o) => (
            <Fragment key={o.id}>
              <tr onClick={() => setOpen(open === o.id ? null : o.id)} style={{ cursor: 'pointer' }}>
                <td><b>{o.number}</b></td>
                <td>{new Date(o.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td>{o.customer.name}<div className="muted" style={{ fontSize: 11 }}>{o.address?.city} · {o.customer.phone}</div></td>
                <td>{inr(o.total)}</td>
                <td>{o.paymentMethod.toUpperCase()}<div className="muted" style={{ fontSize: 11 }}>{PAYMENT_LABEL[o.paymentStatus]}</div></td>
                <td onClick={(e) => e.stopPropagation()}>
                  <select className="select" value={o.status} disabled={o.status === 'cancelled'} onChange={(e) => update(o, e.target.value as OrderStatus)} aria-label={`Status for ${o.number}`}>
                    {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </td>
              </tr>
              {open === o.id && (
                <tr>
                  <td colSpan={6} style={{ background: 'var(--ink-800)' }}>
                    <div className="grid-2">
                      <div>{o.items.map((i) => <div key={i.variantId} style={{ fontSize: 13 }}>{i.qty} × {i.name} ({i.variant}) — {inr(i.lineTotal)}</div>)}{o.coupon && <div className="muted" style={{ fontSize: 12 }}>Coupon {o.coupon}: −{inr(o.discount)}</div>}</div>
                      <div style={{ fontSize: 13 }}>{o.customer.email}<br />{o.address?.line1}{o.address?.line2 ? `, ${o.address.line2}` : ''}, {o.address?.city}, {o.address?.state} {o.address?.pincode}</div>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProductEditor({ initial, onClose, onSaved }: { initial: Product | null; onClose: () => void; onSaved: (p: Product) => void }) {
  const { categories } = useCatalog();
  const toast = useToast();
  const [p, setP] = useState<ProductFormState>(() => ({
    ...emptyProduct,
    ...initial,
    highlights: [0, 1, 2].map((i) => initial?.highlights?.[i] || ['', '']),
    variants: initial?.variants?.map((v) => ({ ...v })) || emptyProduct.variants,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof ProductFormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setP((x) => ({ ...x, [k]: e.target.value }));
  const setVar = (i: number, k: keyof VariantFormRow, v: string) => setP((x) => ({ ...x, variants: x.variants.map((y, j) => (j === i ? { ...y, [k]: v } : y)) }));

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setError('Image must be under 4 MB.'); return; }
    const dataUrl = await new Promise<string | ArrayBuffer | null>((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
    try { const { url } = await api<{ url: string }>('/admin/upload', { method: 'POST', body: { dataUrl } }); setP((x) => ({ ...x, image: url, thumb: url })); toast('Image uploaded.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Upload failed.'); }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    const body = { ...p, variants: p.variants.map((v) => ({ ...v, price: Number(v.price), mrp: Number(v.mrp || v.price), stock: Number(v.stock || 0) })) };
    try {
      const r = initial?.id ? await api<Product>(`/admin/products/${initial.id}`, { method: 'PUT', body }) : await api<Product>('/admin/products', { method: 'POST', body });
      toast(initial?.id ? 'Product updated.' : 'Product added to the store.');
      onSaved(r);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save product.'); }
    setBusy(false);
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={initial?.id ? 'Edit product' : 'Add product'} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal__box" onSubmit={save} style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="display" style={{ fontSize: 34 }}>{initial?.id ? 'EDIT PRODUCT' : 'ADD PRODUCT'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="grid-2">
          <div className="field"><label htmlFor="pe-name">Name</label><input id="pe-name" className="input" value={p.name} onChange={set('name')} required /></div>
          <div className="field"><label htmlFor="pe-brand">Brand</label><input id="pe-brand" className="input" value={p.brand} onChange={set('brand')} required /></div>
        </div>
        <div className="grid-3">
          <div className="field"><label htmlFor="pe-cat">Category</label><select id="pe-cat" className="select" value={p.category} onChange={set('category')}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label htmlFor="pe-flavor">Flavour</label><input id="pe-flavor" className="input" value={p.flavor} onChange={set('flavor')} /></div>
          <div className="field"><label htmlFor="pe-badge">Badge (optional)</label><input id="pe-badge" className="input" value={p.badge} onChange={set('badge')} placeholder="e.g. NEW DROP" /></div>
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div className="line__img" style={{ width: 90, height: 100 }}>{p.image ? <img src={p.image} alt="" /> : <Icon name="upload" />}</div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="pe-img">Product image (transparent PNG works best)</label>
            <input id="pe-img" type="file" accept="image/png,image/jpeg,image/webp" className="input" onChange={(e) => upload(e.target.files?.[0])} />
          </div>
          <div className="field"><label htmlFor="pe-color">Hero colour</label><input id="pe-color" type="color" value={p.heroColor} onChange={set('heroColor')} style={{ width: 56, height: 48, background: 'none', border: 0 }} /></div>
        </div>
        <div className="field"><label htmlFor="pe-desc">Description</label><textarea id="pe-desc" className="textarea" rows={3} value={p.description} onChange={set('description')} /></div>
        <div className="field"><label htmlFor="pe-use">How to use</label><textarea id="pe-use" className="textarea" rows={2} value={p.howToUse} onChange={set('howToUse')} /></div>
        <div>
          <div className="opt-label">Key stats (shown on the product page)</div>
          <div className="grid-3">
            {p.highlights.map((h, i) => (
              <div key={i} style={{ display: 'flex', gap: 6 }}>
                <input className="input" placeholder="25G" aria-label={`Stat ${i + 1} value`} value={h[0]} onChange={(e) => setP((x) => ({ ...x, highlights: x.highlights.map((y, j) => (j === i ? [e.target.value, y[1]] : y)) }))} />
                <input className="input" placeholder="Protein" aria-label={`Stat ${i + 1} label`} value={h[1]} onChange={(e) => setP((x) => ({ ...x, highlights: x.highlights.map((y, j) => (j === i ? [y[0], e.target.value] : y)) }))} />
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="opt-label">Tags</div>
          <div className="chips">
            {['bestseller', 'featured', 'new'].map((t) => (
              <label key={t} className={`chip ${p.tags.includes(t) ? 'is-active' : ''}`} style={{ cursor: 'pointer' }}>
                <input type="checkbox" className="sr-only" checked={p.tags.includes(t)} onChange={(e) => setP((x) => ({ ...x, tags: e.target.checked ? [...x.tags, t] : x.tags.filter((y) => y !== t) }))} />{t}
              </label>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="opt-label">Sizes / variants</div>
          {p.variants.map((v, i) => (
            <div className="variant-row" key={i}>
              <div className="field"><label>Size</label><input className="input" value={v.label} onChange={(e) => setVar(i, 'label', e.target.value)} placeholder="1 kg" /></div>
              <div className="field"><label>Price ₹</label><input className="input" type="number" min="1" value={v.price} onChange={(e) => setVar(i, 'price', e.target.value)} /></div>
              <div className="field"><label>MRP ₹</label><input className="input" type="number" min="1" value={v.mrp} onChange={(e) => setVar(i, 'mrp', e.target.value)} /></div>
              <div className="field"><label>Stock</label><input className="input" type="number" min="0" value={v.stock} onChange={(e) => setVar(i, 'stock', e.target.value)} /></div>
              <button type="button" className="icon-btn" disabled={p.variants.length === 1} onClick={() => setP((x) => ({ ...x, variants: x.variants.filter((_, j) => j !== i) }))} aria-label="Remove variant"><Icon name="x" size={18} /></button>
            </div>
          ))}
          <button type="button" className="link-gold" style={{ justifySelf: 'start' }} onClick={() => setP((x) => ({ ...x, variants: [...x.variants, { label: '', price: '', mrp: '', stock: '' }] }))}>+ Add size</button>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--outline" onClick={onClose}>Cancel</button>
          <button className="btn btn--gold" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button>
        </div>
      </form>
    </div>
  );
}

function Products() {
  const toast = useToast();
  const catalog = useCatalog();
  const [list, setList] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const load = useCallback(() => api<Product[]>('/admin/products').then(setList).catch((e) => toast(e instanceof Error ? e.message : 'Failed to load products.', 'error')), [toast]);
  useEffect(() => { load(); }, [load]);
  const saved = () => { setEditing(null); load(); catalog.reload(); };
  const toggle = async (p: Product) => {
    try {
      if (p.active === false) await api(`/admin/products/${p.id}`, { method: 'PUT', body: { ...p, active: true } });
      else { if (!window.confirm(`Hide “${p.name}” from the store? Past orders are kept.`)) return; await api(`/admin/products/${p.id}`, { method: 'DELETE' }); }
      saved();
    } catch (e) { toast(e instanceof Error ? e.message : 'Action failed.', 'error'); }
  };
  if (!list) return <div className="skeleton" style={{ height: 300 }} />;
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <button className="btn btn--gold btn--sm" onClick={() => setEditing({})}><Icon name="plus" size={14} /> Add product</button>
      </div>
      <div className="panel table-wrap" style={{ padding: 0 }}>
        <table className="table">
          <thead><tr><th /><th>Product</th><th>Category</th><th>Sizes · price · stock</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} style={p.active === false ? { opacity: 0.5 } : undefined}>
                <td><div className="line__img" style={{ width: 48, height: 56 }}><img src={p.thumb || p.image} alt="" /></div></td>
                <td><b>{p.name}</b><div className="muted" style={{ fontSize: 11 }}>{p.brand}</div></td>
                <td>{p.category}</td>
                <td>{p.variants.map((v) => <div key={v.id} style={{ fontSize: 12 }}>{v.label} · {inr(v.price)} · <span style={{ color: v.stock <= 10 ? '#ffb86b' : undefined }}>{v.stock} in stock</span></div>)}</td>
                <td>{p.active === false ? 'Hidden' : 'Live'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="icon-btn" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}><Icon name="edit" size={18} /></button>
                  <button className="remove-btn" onClick={() => toggle(p)}>{p.active === false ? 'Restore' : 'Hide'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <ProductEditor initial={editing.id ? (editing as Product) : null} onClose={() => setEditing(null)} onSaved={saved} />}
    </>
  );
}

function Audience() {
  const [subs, setSubs] = useState<Subscriber[] | null>(null);
  const [msgs, setMsgs] = useState<ContactMessage[] | null>(null);
  useEffect(() => { api<Subscriber[]>('/admin/subscribers').then(setSubs); api<ContactMessage[]>('/admin/messages').then(setMsgs); }, []);
  return (
    <div className="grid-2" style={{ gap: 24, alignItems: 'start' }}>
      <div className="panel"><h3>NEWSLETTER ({subs?.length ?? '…'})</h3>{subs?.map((s) => <div className="sum-row" key={s.email}><span>{s.email}</span><small className="muted">{new Date(s.createdAt).toLocaleDateString('en-IN')}</small></div>)}{subs?.length === 0 && <p className="muted">No subscribers yet.</p>}</div>
      <div className="panel"><h3>MESSAGES ({msgs?.length ?? '…'})</h3>{msgs?.map((m) => <div key={m.id} style={{ borderBottom: '1px solid rgba(255,255,255,.08)', paddingTop: 10, paddingBottom: 10, fontSize: 13 }}><b>{m.name}</b> · <a className="gold" href={`mailto:${m.email}`}>{m.email}</a><p style={{ margin: '4px 0 0' }}>{m.message}</p></div>)}{msgs?.length === 0 && <p className="muted">No messages yet.</p>}</div>
    </div>
  );
}

export default function Admin() {
  const { user, ready } = useAuth();
  const [tab, setTab] = useState('overview');
  useEffect(() => { document.title = 'Admin — Gods Plan Supplement'; }, []);
  if (!ready) return null;
  if (!user || user.role !== 'admin') {
    return <div className="container empty" style={{ minHeight: '50vh' }}><h2>ADMINS ONLY</h2><p className="muted">Log in with the store admin account to manage orders and products.</p><Link className="btn btn--gold" href="/account?next=/admin">Log in</Link></div>;
  }
  return (
    <>
      <div className="page-head">
        <div className="container"><span className="eyebrow">Store admin</span><h1>DASHBOARD</h1>
          <div className="tabs" style={{ marginTop: 20 }}>
            {[['overview', 'OVERVIEW'], ['orders', 'ORDERS'], ['products', 'PRODUCTS'], ['audience', 'SUBSCRIBERS & MESSAGES']].map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'is-active' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
          </div>
        </div>
      </div>
      <div className="container" style={{ paddingTop: 32, paddingBottom: 96 }}>
        {tab === 'overview' && <Overview />}
        {tab === 'orders' && <Orders />}
        {tab === 'products' && <Products />}
        {tab === 'audience' && <Audience />}
      </div>
    </>
  );
}
