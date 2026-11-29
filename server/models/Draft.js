import mongoose from 'mongoose';

const draftSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    schemeId: { type: String, required: true },
    fields: { type: mongoose.Schema.Types.Mixed, default: {} },
    pendingFields: { type: [String], default: [] },
    updatedAt: { type: Date, default: Date.now }
  },
  { minimize: false }
);

draftSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

export default mongoose.model('Draft', draftSchema);
