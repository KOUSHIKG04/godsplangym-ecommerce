import { id } from '../../db.ts';
import { json, readBody, requireAuthUser, tooManyResponse } from '../../http.ts';
import { allow } from '../../lib/throttle.ts';
import { str } from '../../lib/validation.ts';
import { productView } from './productView.ts';
import { getProduct, hasPurchased, insertReview, listCategories, listProducts, listReviews, ratingStats } from './repo.ts';

export async function handleCatalogRoutes(req: Request, url: URL): Promise<Response | null> {
  const { pathname } = url;

  if (req.method === 'GET' && pathname === '/api/categories') {
    const [categories, products] = await Promise.all([listCategories(), listProducts()]);
    return json(categories.map((c) => ({ ...c, count: products.filter((p) => p.category === c.id).length })));
  }

  if (req.method === 'GET' && pathname === '/api/products') {
    const category = url.searchParams.get('category') || '';
    const brand = url.searchParams.get('brand') || '';
    const q = url.searchParams.get('q') || '';
    const sort = url.searchParams.get('sort') || 'featured';
    const tag = url.searchParams.get('tag') || '';
    const min = url.searchParams.get('min');
    const max = url.searchParams.get('max');

    const [products, stats] = await Promise.all([listProducts(), ratingStats()]);
    let list = products.map((p) => productView(p, stats));
    if (category) list = list.filter((p) => p.category === category);
    if (brand) list = list.filter((p) => p.brand === brand);
    if (tag) list = list.filter((p) => p.tags?.includes(tag));
    if (q) {
      const needle = q.toLowerCase();
      list = list.filter((p) => [p.name, p.brand, p.category, p.flavor, p.description].join(' ').toLowerCase().includes(needle));
    }
    if (min) list = list.filter((p) => p.variants.some((v) => v.price >= Number(min)));
    if (max) list = list.filter((p) => p.variants.some((v) => v.price <= Number(max)));

    return json({ products: list, brands: [...new Set(products.map((p) => p.brand))], sort });
  }

  const reviewMatch = /^\/api\/products\/([^/]+)\/reviews$/.exec(pathname);
  if (req.method === 'POST' && reviewMatch) {
    const auth = await requireAuthUser(req);
    if ('error' in auth) return auth.error;
    const user = auth.user;
    if (!(await allow(`review:${user.id}`, 10, 60 * 60 * 1000))) return tooManyResponse();

    const p = await getProduct(decodeURIComponent(reviewMatch[1]), { activeOnly: false });
    if (!p) return json({ error: 'Product not found.' }, 404);

    const body = await readBody(req);
    const rating = Math.round(Number(body?.rating));
    const text = str(body?.text, 1000);
    if (!(rating >= 1 && rating <= 5)) return json({ error: 'Choose a rating from 1 to 5 stars.' }, 400);
    if (text.length < 10) return json({ error: 'Please write at least 10 characters.' }, 400);

    const review = await insertReview({
      id: id('r_'),
      productId: p.id,
      userId: user.id,
      name: user.name,
      city: str(body?.city, 60),
      rating,
      text,
      verified: await hasPurchased(user.id, p.id),
      createdAt: new Date().toISOString(),
    });
    return json(review, 201);
  }

  const detailMatch = /^\/api\/products\/([^/]+)$/.exec(pathname);
  if (req.method === 'GET' && detailMatch) {
    const p = await getProduct(decodeURIComponent(detailMatch[1]));
    if (!p) return json({ error: 'Product not found.' }, 404);
    const [reviews, products, stats] = await Promise.all([listReviews(p.id), listProducts(), ratingStats()]);
    const related = products.filter((x) => x.id !== p.id).map((x) => productView(x, stats));
    return json({ product: productView(p, stats), reviews, related });
  }

  return null;
}
