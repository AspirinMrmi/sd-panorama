import { z } from "zod";

export const createProjectSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(120),
  customer: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  templateId: z.string().cuid().nullable(),
});

export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const projectMetadataSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(120),
  customer: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000),
});

export const projectNodeDetailsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  responsibleUserId: z.string().min(1).nullable().optional().default(null),
  responsibleParty: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((value) => value || null),
  requiresSdFollowUp: z.boolean().optional().default(false),
  contextOnly: z.boolean().optional().default(false),
});

export type ProjectMetadataInput = z.input<typeof projectMetadataSchema>;
export type ProjectNodeDetailsInput = z.input<typeof projectNodeDetailsSchema>;
