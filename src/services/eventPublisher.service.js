import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { getKafkaProducer } from '../config/kafka.js';
import { logger } from '../utils/logger.js';

export async function publishTicketEvent({ type, tenantId, ticketId, payload }) {
  const event = {
    eventId: uuidv4(),
    type,
    tenantId: String(tenantId),
    ticketId: String(ticketId),
    occurredAt: new Date().toISOString(),
    payload,
  };

  try {
    const producer = getKafkaProducer();
    await Promise.race([
      producer.send({
        topic: env.kafkaTopicTicketEvents,
        messages: [
          {
            key: String(ticketId),
            value: JSON.stringify(event),
          },
        ],
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Kafka publish timeout')), 2000)),
    ]);
    logger.info('Kafka event published', { eventId: event.eventId, type, ticketId: event.ticketId });
  } catch (err) {
    logger.warn('Kafka publish failed (API request succeeded)', {
      eventId: event.eventId,
      type,
      ticketId: event.ticketId,
      error: err.message,
    });
  }

  return event;
}
