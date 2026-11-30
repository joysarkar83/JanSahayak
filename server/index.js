import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import voiceRoutes from './routes/voice.js';
import chatRoutes from './routes/chat.js';
import schemeRoutes from './routes/schemes.js';
import draftRoutes from './routes/drafts.js';
import ttsRoutes from './routes/tts.js';
import conversationRoutes from './routes/conversations.js';
import { seedSchemes } from './seed/schemes.js';

dotenv.config({ path: '../.env' });
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jansahayak';

app.use(cors());
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'jansahayak-server' });
});

app.use('/api/auth', authRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/schemes', schemeRoutes);
app.use('/api/drafts', draftRoutes);
app.use('/api/tts', ttsRoutes);
app.use('/api/conversations', conversationRoutes);

async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');
    const count = await seedSchemes();
    console.log(`Seeded ${count} schemes`);
    app.listen(PORT, () => {
      console.log(`JanSahayak server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Server startup error:', err);
    process.exit(1);
  }
}

start();
