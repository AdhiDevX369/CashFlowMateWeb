import { z } from "zod";

export const transactionKindSchema = z.enum(["income", "expense"]);
export const transactionStatusSchema = z.enum(["done", "ongoing", "pending"]);
export const categoryGroupSchema = z.enum([
  "personal",
  "work",
  "donation",
  "investment",
  "custom",
]);

export const upsertTransactionSchema = z.object({
  id: z.string().uuid().optional(),
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters.")
    .max(120, "Title cannot exceed 120 characters."),
  description: z
    .string()
    .trim()
    .max(500, "Description cannot exceed 500 characters.")
    .optional()
    .or(z.literal("")),
  amountMajor: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{1,2})?$/, "Enter a valid positive amount (e.g. 2500.00).")
    .refine((v) => Number(v) > 0, "Amount must be greater than zero."),
  kind: transactionKindSchema,
  status: transactionStatusSchema.default("done"),
  groupType: categoryGroupSchema.default("personal"),
  categoryId: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .or(z.literal("")),
  occurredAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format."),
  isRecurring: z.boolean().default(false),
  recurringInterval: z
    .enum(["weekly", "monthly", "yearly"])
    .optional()
    .nullable(),
  idempotencyKey: z.string().max(100).optional(),
});

export const upsertBudgetSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z
      .string()
      .trim()
      .min(2, "Budget name must be at least 2 characters.")
      .max(100),
    categoryId: z
      .string()
      .uuid()
      .optional()
      .nullable()
      .or(z.literal("")),
    amountMajor: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,2})?$/, "Enter a valid positive budget limit.")
      .refine((v) => Number(v) > 0, "Budget limit must be greater than zero."),
    periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    alertThresholdPct: z.coerce.number().int().min(10).max(100).default(80),
    notes: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .refine((data) => data.periodEnd >= data.periodStart, {
    message: "End date must be on or after start date.",
    path: ["periodEnd"],
  });

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(50),
  kind: transactionKindSchema,
  groupType: categoryGroupSchema.default("personal"),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid hex color.")
    .default("#3C8775"),
  icon: z.string().trim().min(1).max(32).default("wallet"),
});

export const updateProfileSettingsSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  preferredCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code (e.g. LKR, USD)."),
  billingCycleDay: z.coerce.number().int().min(1).max(28),
  taxRatePct: z.coerce.number().min(0).max(60),
  aiConsentEnabled: z.boolean(),
});

export const createKnowledgeNoteSchema = z.object({
  title: z.string().trim().min(3).max(100),
  content: z.string().trim().min(10).max(1500),
});
