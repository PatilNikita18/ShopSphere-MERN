import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext.jsx';
import { money, off } from '../../utils/format.js';
import { Stars } from '../common/ui.jsx';
export default function ProductCard({ p }) {
  const { addToCart, toggleWish, wishIds } = useApp(); const on = wishIds.includes(p.id);
  return (
    <div className="pcard">
      {p.tag && <span className="tag">{p.tag === 'bestseller' ? 'Best seller' : 'New'}</span>}
      <button className={`heart ${on ? 'on' : ''}`} onClick={() => toggleWish(p.id)} aria-label="Toggle wishlist">{on ? '♥' : '♡'}</button>
      <Link to={`/products/${p.slug}`} className="pimgw"><div className="pimg">{p.images?.[0]?.url ? <img src={p.images[0].url} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : p.icon}</div></Link>
      <div className="pbody">
        <Link to={`/products/${p.slug}`} className="pname">{p.name}</Link>
        <Stars rating={p.rating} count={p.reviews} />
        <div><span className="price">{money(p.price)}</span>{off(p) > 0 && <><span className="mrp">{money(p.mrp)}</span><span className="disc">{off(p)}% off</span></>}</div>
        <div className="grow" />
        <button className="btn soft block" disabled={!p.stock} onClick={() => addToCart(p.id)}>{p.stock ? 'Add to cart' : 'Out of stock'}</button>
      </div>
    </div>
  );
}
export const ProductGrid = ({ items }) => <div className="pgrid">{items.map(p => <ProductCard key={p.id} p={p} />)}</div>;
