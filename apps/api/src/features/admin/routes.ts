import crypto from 'node:crypto';
import { id, must, putUpload, sb } from '../../db.ts';
import { json, readBody, requireAuthAdmin } from '../../http.ts';
import { slugify } from '../../lib/validation.ts';
import { productView } from '../catalog/index.ts';
import { getProduct, listProducts, ratingStats, slugTaken } from '../catalog/repo.ts';
import { countCustomers } from '../auth/repo.ts';
import { STATUSES, orderView } from '../orders/index.ts';
import { getOrder, listOrders, orderStats, setOrderStatus } from '../orders/repo.ts';
import { readProductBody } from './productBody.ts';
import type { OrderStatus, Product } from '../../types.ts';

async function saveProduct(p: Product): Promise<void> {
  must(await sb().rpc('save_product', {
    p_product: {
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      category_id: p.category,
      image: p.image,
      thumb: p.thumb ?? null,
      hero_color: p.heroColor ?? null,
      headline: p.headline ?? [],
      flavor: p.flavor ?? '',
      tags: p.tags ?? [],
      badge: p.badge ?? '',
      description: p.description ?? '',
      highlights: p.highlights ?? [],
      nutrition: p.nutrition ?? [],
      how_to_use: p.howToUse ?? '',
      active: p.active !== false,
    },
    p_variants: p.variants,
  }));
}

export async function handleAdminRoutes(req: Request, pathname: string): Promise<Response | null> {
  if (!pathname.startsWith('/api/admin/')) return null;

  const auth = await requireAuthAdmin(req);
  if ('error' in auth) return auth.error;

  if (req.method === 'GET' && pathname === '/api/admin/stats') {
    const [stats, customers, subscribers, products, recent] = await Promise.all([
      orderStats(),
      countCustomers(),
      sb().from('subscribers').select('email', { count: 'exact', head: true }),
      listProducts({ activeOnly: false }),
      listOrders(5),
    ]);
    const lowStock: { productId: string; name: string; variant: string; stock: number }[] = [];
    for (const p of products) {
      for (const v of p.variants) {
        if (v.stock <= 10) lowStock.push({ productId: p.id, name: p.name, variant: v.label, stock: v.stock });
      }
    }
    return json({
      revenue: stats.revenue,
      orders: stats.count,
      openOrders: stats.open,
      customers,
      subscribers: subscribers.count ?? 0,
      products: products.filter((p) => p.active !== false).length,
      lowStock,
      recent: recent.map(orderView),
    });
  }

  if (req.method === 'GET' && pathname === '/api/admin/orders') {
    return json((await listOrders()).map(orderView));
  }

  const orderMatch = /^\/api\/admin\/orders\/([^/]+)$/.exec(pathname);
  if (req.method === 'PATCH' && orderMatch) {
    const order = await getOrder(decodeURIComponent(orderMatch[1]));
    if (!order) return json({ error: 'Order not found.' }, 404);
    const body = await readBody(req);
    const status = body?.status as OrderStatus;
    if (!STATUSES.includes(status)) return json({ error: 'Unknown status.' }, 400);
    if (order.status === 'cancelled') return json({ error: 'Cancelled orders cannot be changed.' }, 409);
    if (status === order.status) return json(orderView(order));
    const ok = await setOrderStatus(order.id, status, {
      note: 'Updated by admin',
      allowedFrom: STATUSES.filter((s) => s !== 'cancelled'),
      restock: status === 'cancelled',
      ...(status === 'cancelled' && order.paymentStatus === 'paid' ? { paymentStatus: 'refund_initiated' as const } : {}),
      ...(status === 'delivered' && order.paymentMethod === 'cod' ? { paymentStatus: 'paid' as const } : {}),
    });
    if (!ok) return json({ error: 'Cancelled orders cannot be changed.' }, 409);
    return json(orderView((await getOrder(order.id))!));
  }

  if (req.method === 'GET' && pathname === '/api/admin/products') {
    const [products, stats] = await Promise.all([listProducts({ activeOnly: false }), ratingStats()]);
    return json(products.map((p) => productView(p, stats)));
  }

  if (req.method === 'POST' && pathname === '/api/admin/products') {
    const body = (await readBody(req)) || {};
    const { errors, data } = await readProductBody(body);
    if (errors.length) return json({ error: errors[0], errors }, 400);
    let slug = slugify(data.name.toLowerCase().includes(data.brand.toLowerCase()) ? data.name : `${data.brand} ${data.name}`);
    while (await slugTaken(slug)) slug += '-' + crypto.randomInt(10, 99);
    const product: Product = { id: id('p_'), slug, ...data, active: true, createdAt: new Date().toISOString() };
    await saveProduct(product);
    const [saved, stats] = await Promise.all([getProduct(product.id, { activeOnly: false }), ratingStats()]);
    return json(productView(saved!, stats), 201);
  }

  const prodMatch = /^\/api\/admin\/products\/([^/]+)$/.exec(pathname);
  if (prodMatch) {
    const product = await getProduct(decodeURIComponent(prodMatch[1]), { activeOnly: false });
    if (!product) return json({ error: 'Product not found.' }, 404);

    if (req.method === 'PUT') {
      const body = (await readBody(req)) || {};
      const { errors, data } = await readProductBody(body, product);
      if (errors.length) return json({ error: errors[0], errors }, 400);
      await saveProduct({ ...product, ...data, active: body?.active !== false });
      const [saved, stats] = await Promise.all([getProduct(product.id, { activeOnly: false }), ratingStats()]);
      return json(productView(saved!, stats));
    }

    if (req.method === 'DELETE') {
      // Soft delete keeps past orders intact.
      must(await sb().from('products').update({ active: false }).eq('id', product.id));
      return json({ ok: true });
    }
  }

  if (req.method === 'POST' && pathname === '/api/admin/upload') {
    const body = await readBody(req);
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl : '';
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) return json({ error: 'Upload a PNG, JPG or WebP image.' }, 400);
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 4 * 1024 * 1024) return json({ error: 'Image must be under 4 MB.' }, 413);
    const file = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`;
    await putUpload(file, buf, `image/${match[1]}`);
    return json({ url: `/uploads/${file}` }, 201);
  }

  if (req.method === 'GET' && pathname === '/api/admin/subscribers') {
    const rows = must(await sb().from('subscribers').select('email, created_at').order('created_at')) as { email: string; created_at: string }[];
    return json(rows.map((r) => ({ email: r.email, createdAt: r.created_at })));
  }

  if (req.method === 'GET' && pathname === '/api/admin/messages') {
    const rows = must(await sb().from('contact_messages').select('*').order('created_at')) as { id: string; name: string; email: string; message: string; created_at: string }[];
    return json(rows.map(({ created_at, ...m }) => ({ ...m, createdAt: created_at })));
  }

  return null;
}
