import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, list, put, type ListBlobResultBlob } from "@vercel/blob";
import { get as getConfig } from "@vercel/global-config";
import {
  getActiveVersionId,
  listVersions,
  readVersion,
  saveVersion,
  setActiveVersion,
} from "@/app/passphrase/word-list-versions";

vi.mock("@vercel/global-config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/global-config")>()),
  get: vi.fn(),
}));
vi.mock("@vercel/oidc", () => ({
  getVercelOidcToken: async () => "deployment-token",
}));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(),
  list: vi.fn(),
  put: vi.fn(),
}));

const prefix = "word-lists/development/versions/";
const blobs = new Map<string, string>();
const blob = (pathname: string) =>
  ({ pathname, size: 5, uploadedAt: new Date(0) }) as ListBlobResultBlob;

describe("word list versions", () => {
  beforeEach(() => {
    blobs.clear();
    vi.mocked(list)
      .mockReset()
      .mockImplementation(async (options) => ({
        blobs: [...blobs.keys()]
          .filter((pathname) => pathname.startsWith(options?.prefix ?? ""))
          .map(blob),
        hasMore: false,
      }));
    vi.mocked(put).mockImplementation(async (pathname, body) => {
      if (blobs.has(pathname)) throw new Error("exists");
      blobs.set(pathname, body as string);
      return { pathname } as Awaited<ReturnType<typeof put>>;
    });
    vi.mocked(get).mockImplementation(async (pathname) =>
      blobs.has(pathname)
        ? ({
            stream: new Response(blobs.get(pathname)).body,
            blob: { url: `https://blob/${pathname}`, uploadedAt: new Date(0) },
          } as Awaited<ReturnType<typeof get>>)
        : null,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("saves words without a trailing empty line", async () => {
    const id = await saveVersion(
      "lista/2024?.txt",
      ["aalto", "yö"],
      new Date(0),
    );

    expect(id).toBe(`${prefix}1970-01-01T00:00:00.000Z/lista_2024_.txt`);
    expect((await readVersion(id)).text).toBe("aalto\nyö");
  });

  it("saves the choice to Global Config", async () => {
    vi.stubEnv(
      "GLOBAL_CONFIG",
      "https://global-config.vercel.com/ecfg_1?token=x",
    );
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: "short-lived" }))
      .mockResolvedValueOnce(Response.json({}));
    vi.stubGlobal("fetch", fetchMock);

    await setActiveVersion("v1");

    const [[tokenUrl, tokenInit], [url, init]] = fetchMock.mock.calls;
    expect(tokenUrl).toBe("https://api.vercel.com/login/oauth/token");
    expect((tokenInit?.body as URLSearchParams).get("subject_token")).toBe(
      "deployment-token",
    );
    expect(url).toBe("https://api.vercel.com/v1/global-config/ecfg_1/items");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer short-lived",
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      items: [
        {
          operation: "upsert",
          key: "active-word-list-development",
          value: "v1",
        },
      ],
    });

    fetchMock.mockResolvedValue(new Response("forbidden", { status: 403 }));
    await expect(setActiveVersion(null)).rejects.toThrow("forbidden");
  });

  it("uses the original list until a version is chosen", async () => {
    vi.stubEnv("GLOBAL_CONFIG", "");
    expect(await getActiveVersionId()).toBeNull();
    expect(getConfig).not.toHaveBeenCalled();

    vi.stubEnv(
      "GLOBAL_CONFIG",
      "https://global-config.vercel.com/ecfg_1?token=x",
    );
    expect(await getActiveVersionId()).toBeNull();
    vi.mocked(getConfig).mockResolvedValue("v1");
    expect(await getActiveVersionId()).toBe("v1");
  });

  it("does not read a path outside the versions", async () => {
    await expect(readVersion("secrets.txt")).rejects.toThrow();
  });

  it("lists all pages, newest first", async () => {
    vi.mocked(list)
      .mockResolvedValueOnce({
        blobs: [blob(`${prefix}2025-01-01T00:00:00.000Z/a.txt`)],
        cursor: "next",
        hasMore: true,
      })
      .mockResolvedValueOnce({
        blobs: [blob(`${prefix}2026-01-01T00:00:00.000Z/b.txt`)],
        hasMore: false,
      });

    expect((await listVersions()).map(({ name }) => name)).toEqual([
      "b.txt",
      "a.txt",
    ]);
  });
});
