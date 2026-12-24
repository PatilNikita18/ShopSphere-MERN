import mongoose from 'mongoose';
import { env } from './env.js';
export async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { maxPoolSize: 20, serverSelectionTimeoutMS: 15000 });
  console.log(`✅ MongoDB connected → database "${mongoose.connection.name}"`);
}
