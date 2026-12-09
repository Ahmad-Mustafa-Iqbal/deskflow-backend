import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/deskflow',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'deskflow_access_secret_change_in_prod',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'deskflow_refresh_secret_change_in_prod',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS || '127.0.0.1:9092').split(',').map((b) => b.trim()),
  kafkaClientId: process.env.KAFKA_CLIENT_ID || 'deskflow-api',
  kafkaTopicTicketEvents: process.env.KAFKA_TOPIC_TICKET_EVENTS || 'ticket.events',
  kafkaTopicTicketDlq: process.env.KAFKA_TOPIC_TICKET_DLQ || 'ticket.events.dlq',
  failNotify: process.env.FAIL_NOTIFY === 'true',
};
