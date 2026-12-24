import ResourcePage from '../../components/common/ResourcePage.jsx';
const R = p => <ResourcePage {...p} />;
const cols = [['Order', 'orderNumber'], ['Deliver to', r => `${r.address?.fullName}, ${r.address?.line1}, ${r.address?.city} – ${r.address?.postalCode}`], ['Phone', 'address.phone'], ['Collect', r => r.cod ? r.codAmount : 'Prepaid', 'money'], ['Status', 'status', 'badge']];
const st = (label, from, status, extra = {}) => ({ label, method: 'PATCH', when: r => from.includes(r.status), url: r => `/shipments/${r._id}/status`, body: () => ({ status }), ...extra });
const actions = [st('Picked up', ['assigned'], 'picked_up'), st('In transit', ['picked_up'], 'in_transit'), st('Out for delivery', ['picked_up', 'in_transit', 'failed'], 'out_for_delivery'),
  { label: 'Delivered', method: 'POST', when: r => r.status === 'out_for_delivery', url: r => `/delivery/orders/${r._id}/complete`, confirm: 'Confirm that the package was delivered (and cash collected for COD)?' },
  { label: 'Failed', tone: 'danger', method: 'PATCH', when: r => r.status === 'out_for_delivery', prompt: 'Reason for failed delivery', url: r => `/shipments/${r._id}/status`, body: (r, v) => ({ status: 'failed', note: v }) }];
export const deliveryNav = [['/delivery', 'Dashboard', '📊'], ['/delivery/orders', 'Assigned orders', '📦'], ['/delivery/history', 'History', '🕘'], ['/delivery/earnings', 'Earnings', '💰'], ['/delivery/notifications', 'Notifications', '🔔'], ['/delivery/profile', 'Profile', '👤']];
export const deliveryRoutes = [
  ['', R({ title: 'Delivery dashboard', dash: '/delivery/dashboard', statDefs: [['📦', 'Active deliveries', 'assigned', 'num'], ['🆕', 'Waiting for pickup', 'pending', 'num'], ['✅', 'Delivered', 'delivered', 'num'], ['⚠️', 'Failed', 'failed', 'num']], load: '/delivery/assignments', cols, actions })],
  ['orders', R({ title: 'Assigned orders', load: '/delivery/assignments', cols, actions })],
  ['history', R({ title: 'Delivery history', load: '/delivery/history', cols: [['Order', 'orderNumber'], ['Delivered to', 'address.fullName'], ['City', 'address.city'], ['Delivered on', 'deliveredAt', 'datetime'], ['Status', 'status', 'badge']] })],
  ['earnings', R({ title: 'Earnings', dash: '/delivery/earnings', statDefs: [['🚚', 'Deliveries', 'deliveries', 'num'], ['💵', 'Per delivery', 'fee', 'money'], ['💰', 'Total earned', 'total', 'money']], rowsKey: 'items', cols: [['Order', 'orderNumber'], ['Delivered on', 'deliveredAt', 'datetime'], ['Amount', 'amount', 'money']] })],
  ['profile', R({ title: 'Profile', form: { url: '/users/me', method: 'PATCH', prefill: '/auth/me', pick: 'user', fields: [['name', 'Name'], ['phone', 'Mobile']] } })],
  ['notifications', R({ title: 'Notifications', load: '/notifications', cols: [['Update', 'title'], ['Details', 'message'], ['When', 'createdAt', 'datetime']] })],
];
