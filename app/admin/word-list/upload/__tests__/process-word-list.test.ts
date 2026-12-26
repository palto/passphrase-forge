import { describe, expect, it } from "vitest";
import {
  cleanWords,
  decodeUtf8,
  hasInnerDash,
  parseWordFile,
} from "@/app/admin/word-list/upload/process-word-list";

const all = { trimDashes: true, removeDuplicates: true };

describe("parseWordFile", () => {
  it("reads the first column of a Kotus table without its header", () => {
    const text =
      "Hakusana\tHomonymia\tSanaluokka\tTaivutustiedot\r\n" +
      "aalto\t\tsubstantiivi\t1*I\r\nkuusi\t1\tnumeraali\t27\r\n";

    expect(parseWordFile(text)).toEqual({
      format: "kotus",
      words: ["aalto", "kuusi"],
    });
  });

  it("reads one word per line and skips empty lines", () => {
    expect(parseWordFile("aalto\n\n prima vista \n")).toEqual({
      format: "plain",
      words: ["aalto", "prima vista"],
    });
  });
});

describe("decodeUtf8", () => {
  it("rejects other encodings", () => {
    const latin1 = new Uint8Array([0x79, 0xf6]); // yö
    expect(() => decodeUtf8(latin1.buffer)).toThrow(TypeError);
  });
});

describe("cleanWords", () => {
  it("removes ordinary and non-breaking dashes from both ends only", () => {
    const result = cleanWords(
      ["suur-", "-suhta", "\u2011aatteinen", "ala\u2011", "3D-tulostin"],
      all,
    );

    expect(result.words).toEqual([
      "suur",
      "suhta",
      "aatteinen",
      "ala",
      "3D-tulostin",
    ]);
    expect(result.trimmedCount).toBe(4);
  });

  it("removes duplicates, including ones created by removing dashes", () => {
    const result = cleanWords(["kuusi", "kuusi", "ala", "ala-", "-"], all);

    expect(result.words).toEqual(["kuusi", "ala"]);
    expect(result.duplicateCount).toBe(2);
  });

  it("leaves the words alone when the options are off", () => {
    const words = ["kuusi", "kuusi", "ala-"];
    const off = { trimDashes: false, removeDuplicates: false };

    expect(cleanWords(words, off).words).toEqual(words);
  });
});

it("finds dashes inside words only", () => {
  expect(
    ["3D-tulostin", "a\u2011b", "ala-", "aalto"].map(hasInnerDash),
  ).toEqual([true, true, false, false]);
});
