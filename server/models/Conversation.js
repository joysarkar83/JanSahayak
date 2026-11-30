import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true },
    speechText: { type: String, default: '' },
    messageKey: { type: String, default: null },
    params: { type: mongoose.Schema.Types.Mixed, default: {} },
    fromVoice: { type: Boolean, default: false },
    ui: { type: mongoose.Schema.Types.Mixed, default: {} },
    draftId: { type: String, default: null }
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } }
);

const conversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, default: 'New Conversation', trim: true },
    language: { type: String, default: 'hinglish' },
    schemeId: { type: String, default: null },
    schemeName: { type: String, default: null },
    draftId: { type: mongoose.Schema.Types.ObjectId, ref: 'Draft', default: null },
    stage: { type: String, default: 'greeting' },
    messages: { type: [messageSchema], default: [] },
    dialogueState: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

export default mongoose.model('Conversation', conversationSchema);
