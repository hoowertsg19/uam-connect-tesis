import { describe, expect, it } from "vitest";
import { NIF_REGEX } from "@/features/auth/utils/validation";

describe("NIF y RUC en registro empresarial", () => {
  it.each(["J0000000000000", "J0310000004340", "R1230003007661", "0013007660022M", "ABC1234567-X"])(
    "acepta %s",
    (nif) => expect(NIF_REGEX.test(nif)).toBe(true),
  );

  it.each(["DEMO-UAM-COMPANY-B", "J000000000000", "0000300766011M", "ABC1234567X"])(
    "rechaza %s",
    (nif) => expect(NIF_REGEX.test(nif)).toBe(false),
  );
});
