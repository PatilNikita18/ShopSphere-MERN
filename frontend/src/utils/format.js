export const money = paise => '₹' + (Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const off = p => (p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0);
export const orderStages = [['confirmed', 'Confirmed'], ['processing', 'Processing'], ['packed', 'Packed'], ['shipped', 'Shipped'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered']];
export const pretty = s => String(s || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
export const dt = d => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
