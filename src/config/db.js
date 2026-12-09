import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export async function connectMongo() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('MongoDB connected', { uri: env.mongoUri });
}

export function isMongoReady() {
  return mongoose.connection.readyState === 1;
}
