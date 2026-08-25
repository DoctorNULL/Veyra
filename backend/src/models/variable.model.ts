import type { z } from "zod";
import type {
  createEnvironmentSchema,
  createVariableSchema,
  environmentSchema,
  randomConfigSchema,
  randomGeneratorSchema,
  updateEnvironmentSchema,
  updateVariableSchema,
  variableSchema,
  variableSourceSchema
} from "../schemas/variable.schema.js";

export type Variable = z.infer<typeof variableSchema>;
export type VariableSource = z.infer<typeof variableSourceSchema>;
export type RandomGenerator = z.infer<typeof randomGeneratorSchema>;
export type RandomConfig = z.infer<typeof randomConfigSchema>;
export type CreateVariableInput = z.infer<typeof createVariableSchema>;
export type UpdateVariableInput = z.infer<typeof updateVariableSchema>;

export type Environment = z.infer<typeof environmentSchema>;
export type CreateEnvironmentInput = z.infer<typeof createEnvironmentSchema>;
export type UpdateEnvironmentInput = z.infer<typeof updateEnvironmentSchema>;
