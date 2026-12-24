import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { api } from '../services/api.js';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const EMPTY = { items: [], subtotal: 0, discount: 0, shippingFee: 0, total: 0, issues: [] };
export function AppProvider({ children }) {
  const nav = useNavigate(); const loc = useLocation();
  const [user, setUser] = useState(null); const [booting, setBooting] = useState(true);
  const [cart, setCart] = useState(EMPTY); const [wishIds, setWishIds] = useState([]); const [categories, setCategories] = useState([]); const [toasts, setToasts] = useState([]);
  const toast = useCallback((msg, type = 'success') => { const id = Date.now() + Math.random(); setToasts(t => [...t, { id, msg, type }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200); }, []);
  const fail = useCallback(e => toast(e?.message || 'Something went wrong', 'error'), [toast]);

  useEffect(() => { api.get('/categories').then(setCategories).catch(() => {}); api.get('/auth/me').then(d => setUser(d.user)).catch(() => {}).finally(() => setBooting(false)); }, []);
  const uid = user?._id;
  useEffect(() => {
    if (user?.role === 'customer') { api.get('/cart').then(setCart).catch(() => {}); api.get('/wishlist').then(d => setWishIds(d.ids)).catch(() => {}); }
    else { setCart(EMPTY); setWishIds([]); }
  }, [uid]); // eslint-disable-line

  const guard = () => {
    if (!user) { toast('Please sign in to continue', 'error'); nav('/login', { state: { from: loc.pathname } }); return false; }
    if (user.role !== 'customer') { toast('Shopping is available on customer accounts', 'error'); return false; }
    return true;
  };
  const refreshCart = () => api.get('/cart').then(setCart).catch(() => {});
  const addToCart = async (productId, quantity = 1, variant) => { if (!guard()) return false; try { setCart(await api.post('/cart/items', { productId, quantity, variant })); toast('Added to cart'); return true; } catch (e) { fail(e); return false; } };
  const setQty = async (id, quantity) => { try { setCart(await api.patch(`/cart/items/${id}`, { quantity })); } catch (e) { fail(e); } };
  const removeFromCart = async id => { try { setCart(await api.del(`/cart/items/${id}`)); } catch (e) { fail(e); } };
  const toggleWish = async id => {
    if (!guard()) return; const has = wishIds.includes(id);
    try { const d = has ? await api.del(`/wishlist/items/${id}`) : await api.post('/wishlist/items', { productId: id }); setWishIds(d.ids); toast(has ? 'Removed from wishlist' : 'Saved to wishlist'); } catch (e) { fail(e); }
  };
  const login = async (identifier, password) => { const d = await api.post('/auth/login', { identifier, password }); setUser(d.user); return d.redirect; };
  const register = async body => { const d = await api.post('/auth/register', body); setUser(d.user); return d.redirect; };
  const logout = async () => { try { await api.post('/auth/logout'); } catch { /* ignore */ } setUser(null); toast('Signed out'); nav('/'); };
  const cartCount = cart.items.reduce((s, i) => s + i.quantity, 0);
  return <Ctx.Provider value={{ user, setUser, booting, cart, cartCount, refreshCart, wishIds, categories, toasts, toast, fail, addToCart, setQty, removeFromCart, toggleWish, login, register, logout }}>{children}</Ctx.Provider>;
}
