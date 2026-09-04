import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  timestamp,
  primaryKey,
  index,
  uniqueIndex,
  check,
  pgRole,
  pgPolicy,
} from "drizzle-orm/pg-core";
import { timestamps } from "./_shared";

export const authenticatedRole = pgRole("authenticated");

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    emailDomain: text("email_domain"), // e.g. "rauellsystems.com"
    planTier: text("plan_tier").notNull().default("free"),
    planExpiresAt: timestamp("plan_expires_at", { withTimezone: true }),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("organizations_email_domain_unique").on(t.emailDomain),
    check(
      "organizations_name_length",
      sql`length(${t.name}) BETWEEN 1 AND 200`,
    ),
    pgPolicy("organization_read_access", {
      as: "permissive",
      for: "select",
      to: authenticatedRole,
      using: sql`(select auth_user_id from organization_members where organization_id = ${t.id} and auth_user_id = auth.user_id()) is not null`,
    }),
  ],
);

export const ORGANIZATION_ROLES = [
  "owner",
  "admin",
  "member",
  "viewer",
] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const organizationMembers = pgTable(
  "organization_members",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    authUserId: text("auth_user_id").notNull(),
    role: text("role").$type<OrganizationRole>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.authUserId] }),
    index("organization_members_auth_user_idx").on(t.authUserId),
    check(
      "organization_members_role_valid",
      sql`${t.role} IN ('owner','admin','member','viewer')`,
    ),
    pgPolicy("organization_members_read_access", {
      as: "permissive",
      for: "select",
      to: authenticatedRole,
      using: sql`${t.authUserId} = auth.user_id() OR (select auth_user_id from organization_members m2 where m2.organization_id = ${t.organizationId} and m2.auth_user_id = auth.user_id()) is not null`,
    }),
  ],
);

export const mpesaTransactions = pgTable(
  "mpesa_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    checkoutRequestId: text("checkout_request_id").notNull().unique(),
    amount: text("amount").notNull(),
    phoneNumber: text("phone_number").notNull(),
    status: text("status").notNull().default("pending"),
    receiptNumber: text("receipt_number"),
    ...timestamps,
  },
  (t) => [
    index("mpesa_transactions_org_idx").on(t.organizationId),
    index("mpesa_transactions_status_idx").on(t.status),
    check("mpesa_transactions_status_valid", sql`${t.status} IN ('pending', 'completed', 'failed')`),
    pgPolicy("mpesa_transactions_read_access", { as: "permissive", for: "select", to: authenticatedRole, using: sql`(select auth_user_id from ${organizationMembers} where organization_id = ${t.organizationId} and auth_user_id = auth.user_id()) is not null` })
  ]
);

export const mpesaAuthTokens = pgTable(
  "mpesa_auth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accessToken: text("access_token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    environment: text("environment").notNull().default("sandbox"),
    ...timestamps,
  }
);

export const mpesaC2bTransactions = pgTable(
  "mpesa_c2b_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    transId: text("trans_id").notNull().unique(),
    transAmount: text("trans_amount").notNull(),
    billRefNumber: text("bill_ref_number").notNull(),
    msisdn: text("msisdn").notNull(),
    firstName: text("first_name"),
    status: text("status").notNull().default("completed"),
    ...timestamps,
  },
  (t) => [
    index("mpesa_c2b_transactions_org_idx").on(t.organizationId),
    index("mpesa_c2b_transactions_trans_idx").on(t.transId),
    pgPolicy("mpesa_c2b_transactions_read_access", { as: "permissive", for: "select", to: authenticatedRole, using: sql`(select auth_user_id from ${organizationMembers} where organization_id = ${t.organizationId} and auth_user_id = auth.user_id()) is not null` })
  ]
);

export const mpesaB2cRequests = pgTable(
  "mpesa_b2c_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: text("conversation_id").unique(),
    originatorConversationId: text("originator_conversation_id").unique(),
    amount: text("amount").notNull(),
    phoneNumber: text("phone_number").notNull(),
    status: text("status").notNull().default("pending"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    ...timestamps,
  },
  (t) => [
    index("mpesa_b2c_requests_status_idx").on(t.status),
    check("mpesa_b2c_requests_status_valid", sql`${t.status} IN ('pending', 'completed', 'failed')`)
  ]
);

export const stripeTransactions = pgTable(
  "stripe_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    checkoutSessionId: text("checkout_session_id").notNull().unique(),
    amount: text("amount").notNull(),
    currency: text("currency").notNull().default("usd"),
    status: text("status").notNull().default("pending"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    ...timestamps,
  },
  (t) => [
    index("stripe_transactions_org_idx").on(t.organizationId),
    index("stripe_transactions_session_idx").on(t.checkoutSessionId),
    check("stripe_transactions_status_valid", sql`${t.status} IN ('pending', 'completed', 'failed')`),
    pgPolicy("stripe_transactions_read_access", { as: "permissive", for: "select", to: authenticatedRole, using: sql`(select auth_user_id from ${organizationMembers} where organization_id = ${t.organizationId} and auth_user_id = auth.user_id()) is not null` })
  ]
);
