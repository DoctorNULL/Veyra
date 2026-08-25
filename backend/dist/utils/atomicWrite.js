import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
/**
 * Write a file atomically: serialise into a temporary file in the same
 * directory, flush it to disk, then rename over the target. A crash or power
 * loss mid-write leaves either the old file or the new one — never a truncated
 * project file.
 */
export async function atomicWriteFile(filePath, contents) {
    const directory = path.dirname(filePath);
    const tempPath = path.join(directory, `.${path.basename(filePath)}.${crypto.randomUUID()}.tmp`);
    let handle;
    try {
        handle = await fs.open(tempPath, "w");
        await handle.writeFile(contents, "utf-8");
        // fsync before rename, otherwise the rename can land before the data does.
        await handle.sync();
        await handle.close();
        handle = undefined;
        await fs.rename(tempPath, filePath);
    }
    catch (error) {
        if (handle) {
            await handle.close().catch(() => undefined);
        }
        await fs.rm(tempPath, { force: true }).catch(() => undefined);
        throw error;
    }
}
/** Atomically write a value as pretty-printed JSON. */
export async function atomicWriteJson(filePath, value) {
    await atomicWriteFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}
//# sourceMappingURL=atomicWrite.js.map