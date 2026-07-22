import { z } from "zod";

export const createProjectSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(120),
  customer: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  templateId: z.string().cuid().nullable(),
});

export type CreateProjectInput = z.input<typeof createProjectSchema>;
