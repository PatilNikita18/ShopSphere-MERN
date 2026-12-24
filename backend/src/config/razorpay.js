import Razorpay from 'razorpay';
import { env, rzpConfigured } from './env.js';
export const rzp = rzpConfigured ? new Razorpay({ key_id: env.rzpKeyId, key_secret: env.rzpSecret }) : null;
