import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usedStandIns } from "@/factory/standins";

let root: string;
const put = async (file: string, content: string) => {
  await mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await writeFile(path.join(root, file), content);
};

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "factory-standins-"));
  await put("app/lib/services/pim.ts", "export const listProducts = 1;\n");
  await put("app/lib/services/erp.ts", "export const getStock = 1;\n");
  await put("app/components/Label.tsx", 'import type { Product } from "@/app/lib/services/pim";\n');
  await put("app/components/List.tsx", 'import { Label } from "@/app/components/Label";\n');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("stand-ins behind data passed in as props", () => {
  it("names the service when a page further up loads it", async () => {
    await put("app/page.tsx", 'import { List } from "./components/List";\nimport { listProducts } from "./lib/services/pim";\n');
    expect(usedStandIns(root, ["app/components/Label.tsx"])).toEqual(["pim"]);
  });

  it("does not name other services the page loads", async () => {
    await put(
      "app/page.tsx",
      'import { List } from "./components/List";\nimport { listProducts } from "./lib/services/pim";\nimport { getStock } from "./lib/services/erp";\n',
    );
    expect(usedStandIns(root, ["app/components/Label.tsx"])).toEqual(["pim"]);
  });

  it("names nothing when nothing that uses the file loads the service", async () => {
    await put("app/page.tsx", 'import { List } from "./components/List";\n');
    expect(usedStandIns(root, ["app/components/Label.tsx"])).toEqual([]);
  });
});
