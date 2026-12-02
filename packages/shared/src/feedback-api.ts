import { z } from "zod";

export const feedbackOkSchema = z.object({
  ok: z.literal(true),
  emailed: z.boolean(),
  stored: z.boolean(),
});

export const feedbackErrorSchema = z.object({
  error: z.string(),
  emailed: z.boolean().optional(),
  stored: z.boolean().optional(),
});

export type FeedbackOk = z.infer<typeof feedbackOkSchema>;
export type FeedbackErrorBody = z.infer<typeof feedbackErrorSchema>;
