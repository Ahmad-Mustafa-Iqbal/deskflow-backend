import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectMongo } from '../config/db.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';
import { Ticket } from '../models/Ticket.js';
import { Comment } from '../models/Comment.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AuditLog } from '../models/AuditLog.js';
import { ProcessedEvent } from '../models/ProcessedEvent.js';
import { runWithoutTenant } from '../utils/tenantContext.js';
import { logger } from '../utils/logger.js';

const DEFAULT_PASSWORD = 'Password123!';

async function seedTenant(name, slug, passwordHash) {
  const tenant = await Tenant.create({ name, slug, ticketSeq: 5 });

  const admin = await User.create({
    tenantId: tenant._id,
    name: `${name} Admin`,
    email: `admin@${slug}.com`,
    passwordHash,
    role: 'admin',
  });

  const agent1 = await User.create({
    tenantId: tenant._id,
    name: `${name} Agent 1`,
    email: `agent1@${slug}.com`,
    passwordHash,
    role: 'agent',
  });

  const agent2 = await User.create({
    tenantId: tenant._id,
    name: `${name} Agent 2`,
    email: `agent2@${slug}.com`,
    passwordHash,
    role: 'agent',
  });

  const customer1 = await User.create({
    tenantId: tenant._id,
    name: `${name} Customer 1`,
    email: `customer1@${slug}.com`,
    passwordHash,
    role: 'customer',
  });

  const customer2 = await User.create({
    tenantId: tenant._id,
    name: `${name} Customer 2`,
    email: `customer2@${slug}.com`,
    passwordHash,
    role: 'customer',
  });

  const ticketSpecs = [
    {
      ticketNumber: 1,
      title: `[${name}] Login page timeout`,
      description: 'Users experience intermittent 504 errors during peak hours.',
      priority: 'high',
      status: 'open',
      assignee: agent1._id,
      createdBy: customer1._id,
    },
    {
      ticketNumber: 2,
      title: `[${name}] Billing invoice PDF missing`,
      description: 'Monthly PDF download link returns empty response.',
      priority: 'medium',
      status: 'in_progress',
      assignee: agent2._id,
      createdBy: customer1._id,
    },
    {
      ticketNumber: 3,
      title: `[${name}] Update notification email template`,
      description: 'Add company logo to footer of support emails.',
      priority: 'low',
      status: 'resolved',
      assignee: agent1._id,
      createdBy: customer2._id,
    },
    {
      ticketNumber: 4,
      title: `[${name}] SSO SAML metadata refresh`,
      description: 'Need updated IdP certificate uploaded for SSO.',
      priority: 'high',
      status: 'closed',
      assignee: agent2._id,
      createdBy: customer2._id,
    },
    {
      ticketNumber: 5,
      title: `[${name}] Export CSV report formatting`,
      description: 'Date column should use ISO-8601 format.',
      priority: 'medium',
      status: 'open',
      assignee: null,
      createdBy: customer1._id,
    },
  ];

  const tickets = await Ticket.insertMany(
    ticketSpecs.map((t) => ({ ...t, tenantId: tenant._id }))
  );

  return {
    tenant,
    users: { admin, agent1, agent2, customer1, customer2 },
    tickets,
  };
}

async function main() {
  await connectMongo();

  await runWithoutTenant(async () => {
    await Promise.all([
      Tenant.deleteMany({}),
      User.deleteMany({}),
      Ticket.deleteMany({}),
      Comment.deleteMany({}),
      RefreshToken.deleteMany({}),
      AuditLog.deleteMany({}),
      ProcessedEvent.deleteMany({}),
    ]);

    const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
    const acme = await seedTenant('Acme', 'acme', passwordHash);
    const globex = await seedTenant('Globex', 'globex', passwordHash);

    logger.info('Database seeded successfully', {
      tenants: [acme.tenant.slug, globex.tenant.slug],
      passwordForAllUsers: DEFAULT_PASSWORD,
      acmeTickets: acme.tickets.length,
      globexTickets: globex.tickets.length,
    });
  });

  await mongoose.disconnect();
}

main().catch((err) => {
  logger.error('Seed failed', { error: err.message, stack: err.stack });
  process.exit(1);
});
