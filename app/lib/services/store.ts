// LOCAL STAND-IN – replace with real system
// JSON storage behind the services. Seed data in mocks/ is never changed; writes go to DATA_DIR.
// Writes are serialised within one process only.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export function seedPath(file: string): string {
  return path.join(process.cwd(), "mocks", file);
}

function dataPath(file: string): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || ".data", file);
}

export async function readJson<T>(file: string): Promise<T> {
  let text: string;
  try {
    text = await readFile(dataPath(file), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    text = await readFile(seedPath(file), "utf8");
  }
  return JSON.parse(text) as T;
}

let queue: Promise<unknown> = Promise.resolve();

/** Reads a file, applies the change and saves the result, one update at a time. */
export function updateJson<T>(file: string, change: (current: T) => T): Promise<T> {
  const run = queue.then(async () => {
    const next = change(await readJson<T>(file));
    const target = dataPath(file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(`${target}.tmp`, JSON.stringify(next, null, 2) + "\n", "utf8");
    await rename(`${target}.tmp`, target);
    return next;
  });
  queue = run.catch(() => undefined);
  return run;
}
