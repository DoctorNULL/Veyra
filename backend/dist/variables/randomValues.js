import crypto from "node:crypto";
/**
 * Hand-rolled generators (spec Section 16) — deliberately not a `faker`-style
 * dependency; the needed set is small and Veyra is meant to stay lightweight
 * (spec Section 51).
 */
const DAY_MS = 24 * 60 * 60 * 1000;
function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
function randomString(length) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let result = "";
    for (let i = 0; i < length; i += 1) {
        result += alphabet[randomInt(0, alphabet.length - 1)];
    }
    return result;
}
function generateInteger(config) {
    const min = config.min ?? 1;
    const max = config.max ?? 1000;
    return String(randomInt(min, max));
}
function generateFloat(config) {
    const min = config.min ?? 0;
    const max = config.max ?? 1000;
    const decimals = config.decimals ?? 2;
    return (Math.random() * (max - min) + min).toFixed(decimals);
}
function generateString(config) {
    return randomString(config.length ?? 10);
}
function generateEmail() {
    return `${randomString(8).toLowerCase()}@example.com`;
}
function generateUsername() {
    return `user_${randomString(6).toLowerCase()}`;
}
function generateBoolean() {
    return String(Math.random() < 0.5);
}
function generateDate(config) {
    const max = config.max ?? Date.now();
    const min = config.min ?? max - 2 * 365 * DAY_MS;
    return new Date(randomInt(min, max)).toISOString();
}
function generatePhone() {
    const digits = (count) => Array.from({ length: count }, () => randomInt(0, 9)).join("");
    return `+1-${digits(3)}-${digits(3)}-${digits(4)}`;
}
function generateIp() {
    return Array.from({ length: 4 }, () => randomInt(0, 255)).join(".");
}
export function generate(generator, config) {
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
//# sourceMappingURL=randomValues.js.map