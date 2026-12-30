import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const PackageSchema = z.object({ dependencies: z.record(z.string(), z.string()) });

/** The built SDK in a project that has only its `dependencies`, as an install without the optional packages. */
describe("the SDK without its optional packages", () =>
{
  let project = "";

  beforeAll(async () =>
  {
    project = await mkdtemp(path.join(tmpdir(), "jarvix-sdk-install-"));
    const modules = path.join(project, "node_modules");
    const installed = path.join(modules, "@agentjarvix/sdk");
    const { dependencies } = PackageSchema.parse(
      JSON.parse(await readFile(path.join(root, "package.json"), "utf8")),
    );
    await mkdir(installed, { recursive: true });
    await cp(path.join(root, "package.json"), path.join(installed, "package.json"));
    for (const name of Object.keys(dependencies))
    {
      await mkdir(path.dirname(path.join(modules, name)), { recursive: true });
      await symlink(await realpath(path.join(root, "node_modules", name)), path.join(modules, name));
    }
    const build = path.join(root, "config/typescript/tsconfig.build.json");
    const compiler = path.join(root, "node_modules/typescript/bin/tsc");
    await run(process.execPath, [compiler, "-p", build, "--outDir", path.join(installed, "dist")]);
  }, 60_000);
  afterAll(async () =>
  {
    await rm(project, { recursive: true, force: true });
  });

  async function imported(name: string): Promise<string>
  {
    const script = `console.log(Object.keys(await import(${JSON.stringify(name)})).join())`;
    const { stdout } = await run(process.execPath, ["--input-type=module", "--eval", script], {
      cwd: project,
    });
    return stdout;
  }

  it("does not have them", async () =>
  {
    await expect(imported("@mastra/core/agent")).rejects.toThrow("ERR_MODULE_NOT_FOUND");
    await expect(imported("@ai-sdk/provider")).rejects.toThrow("ERR_MODULE_NOT_FOUND");
  });

  it.each([
    ["@agentjarvix/sdk/access", "readServiceCaller"],
    ["@agentjarvix/sdk/capability", "defineCapability"],
    ["@agentjarvix/sdk/web-channel", "openWebConversation"],
  ])("runs %s", async (name, exported) =>
  {
    expect(await imported(name)).toContain(exported);
  });
});
