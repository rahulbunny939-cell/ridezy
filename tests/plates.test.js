import test from "node:test";
import assert from "node:assert/strict";
import { validateRC, normalizePlate } from "../src/lib/indian-docs.js";

test("Indian car and bike registrations", () => {
  for (const value of ["TS09AB1234", "tg 09 ab 1234", "MH-02-CD-5678", "DL 8 CAF 1234", "KA01A7", "KL011234", "21 BH 0001 A", "24BH1234ZZ"])
    assert.equal(validateRC(value), true, value);
  assert.equal(normalizePlate(" tg-09 ab 1234 "), "TG09AB1234");
});

test("invalid registrations", () => {
  for (const value of ["", null, "ZZ09AB1234", "TS00AB1234", "KA01A0000", "MH02AB12345", "AP@02A1234", "TS--09A123", "20BH1234A", "24BH0000AA", "23BH1234IO", "24BH123AB", "1234"])
    assert.equal(validateRC(value), false, String(value));
});
