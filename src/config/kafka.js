import { Kafka, logLevel } from 'kafkajs';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export const kafka = new Kafka({
  clientId: env.kafkaClientId,
  brokers: env.kafkaBrokers,
  logLevel: logLevel.NOTHING,
  connectionTimeout: 2000,
  requestTimeout: 3000,
  retry: {
    initialRetryTime: 200,
    retries: 2,
  },
});

const producer = kafka.producer({
  allowAutoTopicCreation: false,
});

let producerConnected = false;

export async function ensureKafkaTopics() {
  const admin = kafka.admin();
  try {
    await admin.connect();
    const existing = await admin.listTopics();
    const toCreate = [];

    if (!existing.includes(env.kafkaTopicTicketEvents)) {
      toCreate.push({
        topic: env.kafkaTopicTicketEvents,
        numPartitions: 3,
        replicationFactor: 1,
      });
    }
    if (!existing.includes(env.kafkaTopicTicketDlq)) {
      toCreate.push({
        topic: env.kafkaTopicTicketDlq,
        numPartitions: 1,
        replicationFactor: 1,
      });
    }

    if (toCreate.length > 0) {
      await admin.createTopics({ topics: toCreate, waitForLeaders: true });
      logger.info('Kafka topics created', { topics: toCreate.map((t) => t.topic) });
    }
  } finally {
    await admin.disconnect().catch(() => {});
  }
}

export async function connectKafkaProducer() {
  producer.on('producer.connect', () => {
    producerConnected = true;
  });
  producer.on('producer.disconnect', () => {
    producerConnected = false;
  });

  try {
    await ensureKafkaTopics();
    await producer.connect();
    producerConnected = true;
    logger.info('Kafka producer connected', { brokers: env.kafkaBrokers });
  } catch (err) {
    producerConnected = false;
    logger.warn('Kafka connection failed (API will continue without blocking writes)', { error: err.message });
  }
}

export function getKafkaProducer() {
  return producer;
}

export function isKafkaProducerReady() {
  return producerConnected;
}

export async function checkKafkaHealth() {
  const admin = kafka.admin();
  try {
    await Promise.race([
      admin.connect().then(() => admin.fetchTopicMetadata({ topics: [env.kafkaTopicTicketEvents] })),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Kafka health timeout')), 1500)),
    ]);
    producerConnected = true;
    return true;
  } catch {
    return false;
  } finally {
    await admin.disconnect().catch(() => {});
  }
}
