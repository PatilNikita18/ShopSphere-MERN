import { useState } from 'react';
import { qs } from '../../services/api.js';
import { useFetch } from '../../hooks/useFetch.js';
import { ProductGrid } from './ProductCard.jsx';
import { Pagination, Empty, Loader } from '../common/ui.jsx';
/** Server-driven listing: every filter, sort and page is a real API query. */
export default function ProductListing({ fixed = {} }) {
  const [f, setF] = useState({ brand: [], max: 10000, rating: 0, inStock: false, sort: 'popular', page: 1 });
  const brands = useFetch('/brands'); const set = patch => setF(s => ({ ...s, page: 1, ...patch }));
  const path = '/products' + qs({ ...fixed, limit: 8, page: f.page, sort: f.sort, brand: f.brand.join(','), maxPrice: f.max < 10000 ? f.max * 100 : '', rating: f.rating, inStock: f.inStock });
  const { data, loading, error } = useFetch(path);
  const reset = () => setF({ brand: [], max: 10000, rating: 0, inStock: false, sort: f.sort, page: 1 });
  return (
    <div className="listing">
      <aside className="card filters">
        <div className="row between"><h3>Filters</h3><button className="chip" onClick={reset}>Reset</button></div>
        <h3>Brand</h3>{(brands.data || []).slice(0, 10).map(b => <label key={b.slug} className="chk"><input type="checkbox" checked={f.brand.includes(b.slug)} onChange={() => set({ brand: f.brand.includes(b.slug) ? f.brand.filter(x => x !== b.slug) : [...f.brand, b.slug] })} />{b.name}</label>)}
        <h3>Max price: ₹{f.max.toLocaleString('en-IN')}{f.max >= 10000 && '+'}</h3><input type="range" min="300" max="10000" step="100" value={f.max} onChange={e => set({ max: +e.target.value })} style={{ width: '100%' }} />
        <h3>Rating</h3><select className="input" value={f.rating} onChange={e => set({ rating: +e.target.value })}><option value={0}>Any</option><option value={4}>4★ & up</option><option value={4.5}>4.5★ & up</option></select>
        <label className="chk mt"><input type="checkbox" checked={f.inStock} onChange={e => set({ inStock: e.target.checked })} />In stock only</label>
      </aside>
      <div>
        <div className="row between wrap"><span className="muted"><b>{data?.pagination?.total ?? '…'}</b> products</span>
          <select className="input" style={{ width: 200 }} value={f.sort} onChange={e => set({ sort: e.target.value })}><option value="popular">Most popular</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="rating">Top rated</option><option value="newest">Newest</option></select></div>
        <div className="mt">{loading ? <Loader /> : error ? <Empty icon="⚠️" title="Couldn't load products" text={error.message} /> : data.products.length ? <ProductGrid items={data.products} /> : <Empty icon="🔎" title="No products match" text="Try removing a filter or widening the price range." />}</div>
        {data && <Pagination page={f.page} pages={data.pagination.totalPages} onChange={page => setF(s => ({ ...s, page }))} />}
      </div>
    </div>
  );
}
