import crypto from "node:crypto";
import type { RandomConfig, RandomGenerator } from "../models/variable.model.js";

/**
 * Hand-rolled generators (spec Section 16) — deliberately not a `faker`-style
 * dependency; the needed set is small and Veyra is meant to stay lightweight
 * (spec Section 51).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomString(length: number): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += alphabet[randomInt(0, alphabet.length - 1)];
  }
  return result;
}

function generateInteger(config: RandomConfig): string {
  const min = config.min ?? 1;
  const max = config.max ?? 1000;
  return String(randomInt(min, max));
}

function generateFloat(config: RandomConfig): string {
  const min = config.min ?? 0;
  const max = config.max ?? 1000;
  const decimals = config.decimals ?? 2;
  return (Math.random() * (max - min) + min).toFixed(decimals);
}

function generateString(config: RandomConfig): string {
  return randomString(config.length ?? 10);
}

function generateEmail(): string {
  return `${randomString(8).toLowerCase()}@example.com`;
}

function generateUsername(): string {
  return `user_${randomString(6).toLowerCase()}`;
}

function generateBoolean(): string {
  return String(Math.random() < 0.5);
}

function generateDate(config: RandomConfig): string {
  const max = config.max ?? Date.now();
  const min = config.min ?? max - 2 * 365 * DAY_MS;
  return new Date(randomInt(min, max)).toISOString();
}

function generatePhone(): string {
  const digits = (count: number) => Array.from({ length: count }, () => randomInt(0, 9)).join("");
  return `+1-${digits(3)}-${digits(3)}-${digits(4)}`;
}

function generateIp(): string {
  return Array.from({ length: 4 }, () => randomInt(0, 255)).join(".");
}

export function generate(generator: RandomGenerator, config: RandomConfig): string {
  switch (generator) {
    case "integer":
      return generateInteger(config);
    case "float":
      return generateFloat(config);
    case "string":
      return generateString(config);
    case "uuid":
      return crypto.randomUUID();
    case "email":
      return generateEmail();
    case "username":
      return generateUsername();
    case "boolean":
      return generateBoolean();
    case "date":
      return generateDate(config);
    case "phone":
      return generatePhone();
    case "ip":
      return generateIp();
  }
}
