import { beforeEach, expect, it, vi } from "vitest";
import { getPasswordGenerator } from "@/app/passphrase/server";
import {
  getActiveVersionId,
  readVersion,
} from "@/app/passphrase/word-list-versions";

vi.mock("@/app/passphrase/word-list-versions", () => ({
  getActiveVersionId: vi.fn(),
  readVersion: vi.fn(),
}));

const fetchMock = vi.fn<typeof fetch>();
const word = async () => (await getPasswordGenerator()).getRandomWord();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async () => new Response("alkuperäinen"));
  vi.mocked(readVersion).mockReset();
});

it("follows the active version and loads each list once", async () => {
  vi.mocked(getActiveVersionId).mockResolvedValue(null);
  expect(await word()).toBe("alkuperäinen");
  expect(await word()).toBe("alkuperäinen");
  expect(fetchMock).toHaveBeenCalledTimes(1);

  vi.mocked(getActiveVersionId).mockResolvedValue("v2");
  vi.mocked(readVersion).mockResolvedValue({
    text: "uusi",
    url: "https://blob/x",
    uploadedAt: new Date(),
  });
  expect(await word()).toBe("uusi");
  expect(await word()).toBe("uusi");
  expect(readVersion).toHaveBeenCalledTimes(1);
});

it("tries again after a failed load", async () => {
  vi.mocked(getActiveVersionId).mockResolvedValue("v3");
  vi.mocked(readVersion).mockRejectedValueOnce(new Error("unavailable"));
  await expect(getPasswordGenerator()).rejects.toThrow("unavailable");

  vi.mocked(readVersion).mockResolvedValue({
    text: "sana",
    url: "https://blob/x",
    uploadedAt: new Date(),
  });
  expect(await word()).toBe("sana");
});
