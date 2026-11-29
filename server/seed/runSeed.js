import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { seedSchemes } from './schemes.js';

dotenv.config({ path: '../.env' });
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jansahayak';

async function run() {
  await mongoose.connect(MONGODB_URI);
  const count = await seedSchemes();
  console.log(`Seeded ${count} schemes into MongoDB.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
