import { env } from '../config/env.js';
import { connectMongo } from '../config/db.js';
import { kafka, ensureKafkaTopics } from '../config/kafka.js';
import { ProcessedEvent } from '../models/ProcessedEvent.js';
import { logger } from '../utils/logger.js';

const CONSUMER_GROUP = 'notification-service';
const MAX_RETRIES = 3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendNotification(event) {
  if (process.env.FAIL_NOTIFY === 'true') {
    throw new Error('Simulated notification failure (FAIL_NOTIFY=true)');
  }

  const recipient = event.payload?.customerEmail || 'customer@tenant.local';
  logger.info('Email notification sent', {
    consumerGroup: CONSUMER_GROUP,
    eventId: event.eventId,
    type: event.type,
    tenantId: event.tenantId,
    ticketId: event.ticketId,
    to: recipient,
  });
}

async function processWithRetry(event, dlqProducer) {
  const alreadyProcessed = await ProcessedEvent.findOne({
    eventId: event.eventId,
    consumerGroup: CONSUMER_GROUP,
  });

  if (alreadyProcessed) {
    logger.info('Duplicate event skipped (idempotent)', {
      consumerGroup: CONSUMER_GROUP,
      eventId: event.eventId,
    });
    return;
  }

  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await sendNotification(event);
      try {
        await ProcessedEvent.create({
          eventId: event.eventId,
          consumerGroup: CONSUMER_GROUP,
        });
      } catch (dbErr) {
        if (dbErr.code === 11000) {
          logger.info('Duplicate event race skipped (idempotent)', {
            consumerGroup: CONSUMER_GROUP,
            eventId: event.eventId,
          });
          return;
        }
        throw dbErr;
      }
      return;
    } catch (err) {
      lastError = err;
      const backoffMs = 500 * Math.pow(2, attempt - 1);
      logger.warn('Notification attempt failed, retrying', {
        consumerGroup: CONSUMER_GROUP,
        eventId: event.eventId,
        attempt,
        maxRetries: MAX_RETRIES,
        backoffMs,
        error: err.message,
      });
      if (attempt < MAX_RETRIES) {
        await sleep(backoffMs);
      }
    }
  }

  // Publish to DLQ after 3 failed attempts
  const dlqMessage = {
    ...event,
    dlqMetadata: {
      consumerGroup: CONSUMER_GROUP,
      failedAt: new Date().toISOString(),
      reason: lastError?.message || 'Unknown error',
      attempts: MAX_RETRIES,
    },
  };

  await dlqProducer.send({
    topic: env.kafkaTopicTicketDlq,
    messages: [
      {
        key: String(event.ticketId),
        value: JSON.stringify(dlqMessage),
      },
    ],
  });

  logger.error('Event sent to DLQ after max retries', {
    consumerGroup: CONSUMER_GROUP,
    eventId: event.eventId,
    dlqTopic: env.kafkaTopicTicketDlq,
    reason: lastError?.message,
  });
}

async function start() {
  await connectMongo();
  await ensureKafkaTopics();

  const consumer = kafka.consumer({ groupId: CONSUMER_GROUP });
  const dlqProducer = kafka.producer();

  await dlqProducer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: env.kafkaTopicTicketEvents, fromBeginning: true });

  logger.info('Notification consumer started', {
    groupId: CONSUMER_GROUP,
    topic: env.kafkaTopicTicketEvents,
    failNotify: process.env.FAIL_NOTIFY === 'true',
  });

  await consumer.run({
    eachMessage: async ({ message }) => {
      if (!message.value) return;
      try {
        const event = JSON.parse(message.value.toString());
        await processWithRetry(event, dlqProducer);
      } catch (err) {
        logger.error('Failed to process Kafka message in notification consumer', {
          error: err.message,
        });
      }
    },
  });
}

start().catch((err) => {
  logger.error('Notification consumer crashed', { error: err.message, stack: err.stack });
  process.exit(1);
});
