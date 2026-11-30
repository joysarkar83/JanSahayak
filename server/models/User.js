import mongoose from 'mongoose';
import { LANGUAGE_CODES } from '../i18n/languages.js';

const profileSchema = new mongoose.Schema(
  {
    name: { type: String, default: null },
    age: { type: Number, default: null },
    gender: { type: String, default: null },
    state: { type: String, default: null },
    district: { type: String, default: null },
    occupation: { type: String, default: null },
    annual_income: { type: Number, default: null },
    land_acres: { type: Number, default: null },
    category: { type: String, default: null },
    extra: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { _id: false, minimize: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true },
    language: {
      type: String,
      enum: LANGUAGE_CODES,
      default: 'hinglish'
    },
    profile: {
      type: profileSchema,
      default: () => ({ extra: {} })
    }
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
