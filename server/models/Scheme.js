import mongoose from 'mongoose';

const schemeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    minAge: { type: Number, default: null },
    maxAge: { type: Number, default: null },
    maxIncome: { type: Number, default: null },
    occupations: { type: [String], default: [] },
    gender: { type: String, default: null },
    states: { type: [String], default: [] },
    requiredFields: { type: [String], required: true },
    requiredDocs: { type: [String], default: [] },
    portalUrl: { type: String, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('Scheme', schemeSchema);
