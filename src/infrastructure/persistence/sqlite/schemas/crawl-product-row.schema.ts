import { z } from 'zod';

export const crawlProductRowSchema = z.object({
  job_id: z.string().trim().min(1),
  title: z.string().trim().min(1).nullable(),
  normal_price: z.string().trim().min(1).nullable(),
  discount_price: z.string().trim().min(1).nullable(),
  product_url: z.string().trim().min(1),
  image_url: z.url().nullable(),
  status: z.enum(['success', 'unavailable', 'error']),
  error_message: z.string().trim().min(1).nullable(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type CrawlProductRow = z.infer<typeof crawlProductRowSchema>;
