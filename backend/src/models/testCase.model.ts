import type { z } from "zod";
import type {
  assertionSchema,
  createTestCaseSchema,
  generateTestCasesSchema,
  mutationTypeSchema,
  runTestCasesSchema,
  testCaseSchema,
  updateTestCaseSchema
} from "../schemas/testCase.schema.js";

export type Assertion = z.infer<typeof assertionSchema>;
export type MutationType = z.infer<typeof mutationTypeSchema>;
export type TestCase = z.infer<typeof testCaseSchema>;
export type CreateTestCaseInput = z.infer<typeof createTestCaseSchema>;
export type UpdateTestCaseInput = z.infer<typeof updateTestCaseSchema>;
export type GenerateTestCasesInput = z.infer<typeof generateTestCasesSchema>;
export type RunTestCasesInput = z.infer<typeof runTestCasesSchema>;

/** One assertion's judged outcome against a dispatched request's ExecuteResult. */
export interface AssertionOutcome {
  assertionId: string;
  type: Assertion["type"];
  passed: boolean;
  message?: string;
  actual?: string;
}
