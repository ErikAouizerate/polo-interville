import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("escapes separators, quotes and uses French decimals", () => {
    const csv = toCsv([
      ["a;b", 'say "hi"', 1.5],
      ["Léa", null, 2],
    ]);
    expect(csv).toBe('﻿"a;b";"say ""hi""";1,5\r\nLéa;;2\r\n');
  });
});
