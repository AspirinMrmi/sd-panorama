import { z } from "zod";

const templateNameSchema = z.string().trim().min(1).max(120);
const templateNodeNameSchema = z.string().trim().min(1).max(80);
const templateDescriptionSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => (value ? value : undefined));

export const createTemplateSchema = z.object({
  name: templateNameSchema,
  nodes: z.array(templateNodeNameSchema).min(1).max(20),
  description: templateDescriptionSchema,
  forkedFromId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export const updateTemplateSchema = z.object({
  id: z.string().min(1),
  name: templateNameSchema,
  nodes: z.array(templateNodeNameSchema).min(1).max(20),
  description: templateDescriptionSchema,
});

export const deleteTemplateSchema = z.string().min(1);

export type CreateTemplateInput = z.input<typeof createTemplateSchema>;
export type UpdateTemplateInput = z.input<typeof updateTemplateSchema>;
