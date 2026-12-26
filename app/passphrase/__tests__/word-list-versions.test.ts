import { beforeEach, describe, expect, it, vi } from "vitest";
import { get, head, list, put, type ListBlobResultBlob } from "@vercel/blob";
import {
  getActiveVersionId,
  listVersions,
  readVersion,
  saveVersion,
  setActiveVersion,
} from "@/app/passphrase/word-list-versions";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(),
  head: vi.fn(),
  list: vi.fn(),
  put: vi.fn(),
}));

const prefix = "word-lists/development/versions/";
const blobs = new Map<string, string>();
const blob = (pathname: string) =>
  ({ pathname, size: 5, uploadedAt: new Date(0) }) as ListBlobResultBlob;

describe("word list versions", () => {
  beforeEach(() => {
    vi.stubEnv("BLOB_STORE_ID", "store_test");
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
    vi.mocked(head).mockImplementation(async (pathname) => {
      if (!blobs.has(pathname)) throw new Error("not found");
      return {} as Awaited<ReturnType<typeof head>>;
    });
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

  it("uses the original list until a version is activated", async () => {
    expect(await getActiveVersionId()).toBeNull();

    const id = await saveVersion("a.txt", ["aalto"]);
    expect(await getActiveVersionId()).toBeNull();

    await setActiveVersion(id, new Date(1));
    expect(await getActiveVersionId()).toBe(id);

    await setActiveVersion(null, new Date(2));
    expect(await getActiveVersionId()).toBeNull();
  });

  it("does not activate a missing version or a path outside the versions", async () => {
    await expect(setActiveVersion(`${prefix}x/a.txt`)).rejects.toThrow();
    await expect(setActiveVersion("secrets.txt")).rejects.toThrow();
    await expect(readVersion("secrets.txt")).rejects.toThrow();
    expect(blobs.size).toBe(0);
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

  it("does not call Blob when no store is connected", async () => {
    vi.stubEnv("BLOB_STORE_ID", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.mocked(get).mockClear();

    expect(await getActiveVersionId()).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});
