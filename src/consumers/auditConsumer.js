import { env } from '../config/env.js';
import { connectMongo } from '../config/db.js';
import { kafka, ensureKafkaTopics } from '../config/kafka.js';
import { AuditLog } from '../models/AuditLog.js';
import { runWithoutTenant } from '../utils/tenantContext.js';
import { logger } from '../utils/logger.js';

const CONSUMER_GROUP = 'audit-service';

async function start() {
  await connectMongo();
  await ensureKafkaTopics();

  const consumer = kafka.consumer({ groupId: CONSUMER_GROUP });
  await consumer.connect();
  await consumer.subscribe({ topic: env.kafkaTopicTicketEvents, fromBeginning: true });

  logger.info('Audit consumer started', {
    groupId: CONSUMER_GROUP,
    topic: env.kafkaTopicTicketEvents,
  });

  await consumer.run({
    eachMessage: async ({ message }) => {
      if (!message.value) return;
      try {
        const event = JSON.parse(message.value.toString());
        await runWithoutTenant(async () => {
          try {
            await AuditLog.create({
              eventId: event.eventId,
              type: event.type,
              tenantId: event.tenantId,
              ticketId: event.ticketId,
              occurredAt: new Date(event.occurredAt),
              payload: event.payload || {},
            });
            logger.info('Audit log stored', {
              consumerGroup: CONSUMER_GROUP,
              eventId: event.eventId,
              type: event.type,
              tenantId: event.tenantId,
            });
          } catch (err) {
            if (err.code === 11000) {
              logger.info('Duplicate audit event skipped (idempotent)', {
                consumerGroup: CONSUMER_GROUP,
                eventId: event.eventId,
              });
              return;
            }
            throw err;
          }
        });
      } catch (err) {
        logger.error('Failed to process Kafka message in audit consumer', {
          error: err.message,
        });
      }
    },
  });
}

start().catch((err) => {
  logger.error('Audit consumer crashed', { error: err.message, stack: err.stack });
  process.exit(1);
});
