/** Mirrors the backend variable/environment models (backend/src/models/variable.model.ts). */

export type RandomGenerator =
  | "integer"
  | "float"
  | "string"
  | "uuid"
  | "email"
  | "username"
  | "boolean"
  | "date"
  | "phone"
  | "ip";

export interface RandomConfig {
  min?: number;
  max?: number;
  decimals?: number;
  length?: number;
}

export type VariableSource =
  | { type: "list"; values: string[] }
  | { type: "random"; generator: RandomGenerator; config: RandomConfig };

export interface Variable {
  id: string;
  name: string;
  source: VariableSource;
  environmentOverrides: Record<string, string[]>;
  createdAt: string;
  updatedAt: string;
}

export type VariableDraft = Omit<Variable, "id" | "createdAt" | "updatedAt">;

export interface Environment {
  id: string;
  name: string;
  /** TLS-verification override for this environment (Phase 12). Null = inherit from project. */
  verifyTls: boolean | null;
  createdAt: string;
}

export function makeLocalVariableId(): string {
  return `local-var-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

export function emptyListVariable(): VariableDraft {
  return { name: "", source: { type: "list", values: [] }, environmentOverrides: {} };
}

export const RANDOM_GENERATOR_LABELS: Record<RandomGenerator, string> = {
  integer: "Integer",
  float: "Float",
  string: "String",
  uuid: "UUID",
  email: "Email",
  username: "Username",
  boolean: "Boolean",
  date: "Date",
  phone: "Phone",
  ip: "IP Address"
};
