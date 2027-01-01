import { afterEach, expect, it, vi } from "vitest";
import { getTestModels } from "@/app/admin/passphrases/models";

afterEach(() => vi.unstubAllGlobals());

it("lists the language models with the levels they support", async () => {
  const model = (id: string, rest = {}) => ({ id, type: "language", ...rest });
  vi.stubGlobal("fetch", async () =>
    Response.json({
      data: [
        model("c/effort", {
          reasoning_options: [
            { type: "toggle" },
            { type: "effort", values: ["none", "low"] },
          ],
        }),
        model("b/toggle", { reasoning_options: [{ type: "toggle" }] }),
        model("a/plain"),
        model("a/plain-batch"),
        { id: "a/image", type: "image" },
      ],
    }),
  );

  expect(await getTestModels()).toEqual([
    { id: "a/plain", levels: [] },
    { id: "b/toggle", levels: ["none"] },
    { id: "c/effort", levels: ["none", "low"] },
  ]);
});
