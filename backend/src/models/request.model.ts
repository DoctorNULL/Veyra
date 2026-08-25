import type { z } from "zod";
import type {
  assignCategoryRequestsSchema,
  categorySchema,
  createCategorySchema,
  createRequestSchema,
  duplicateCategorySchema,
  reorderCategoriesSchema,
  requestSchema,
  updateCategorySchema,
  updateRequestSchema
} from "../schemas/request.schema.js";

export type Request = z.infer<typeof requestSchema>;
export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;

export type Category = z.infer<typeof categorySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type DuplicateCategoryInput = z.infer<typeof duplicateCategorySchema>;
export type ReorderCategoriesInput = z.infer<typeof reorderCategoriesSchema>;
export type AssignCategoryRequestsInput = z.infer<typeof assignCategoryRequestsSchema>;

export interface CategoryStats {
  categoryId: string;
  requestCount: number;
  testCount: number;
  lastExecution: string | null;
  successRate: number | null; // percentage e.g. 95.5
  avgResponseTimeMs: number | null;
}

