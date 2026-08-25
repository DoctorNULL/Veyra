import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * Create an isolated temporary projects directory so tests never touch the
 * real `projects/` folder.
 */
export async function makeTempProjectsDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "veyra-test-"));
}

export async function removeTempDir(dir: string): Promise<void> {
  await fs.rm(dir, { recursive: true, force: true });
}
