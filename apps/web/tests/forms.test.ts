import { describe, expect, test } from "bun:test";
import { ApiError } from "../src/shared/api/client.ts";
import { applyServerErrors, digits } from "../src/shared/lib/forms.ts";

function recorder() {
  const set: Record<string, string | undefined> = {};
  const setError = (name: string, error: { message?: string }) => {
    set[name] = error.message;
  };
  return { set, setError };
}

describe("applyServerErrors", () => {
  test("puts each API field message on the matching form field", () => {
    const { set, setError } = recorder();
    const error = new ApiError("Please check your details.", 422, {
      "address.pincode": "Enter a valid 6-digit PIN code.",
      "customer.phone": "Enter a 10-digit mobile number.",
    });
    expect(applyServerErrors(setError, error)).toBe("Please check your details.");
    expect(set).toEqual({
      "address.pincode": "Enter a valid 6-digit PIN code.",
      "customer.phone": "Enter a 10-digit mobile number.",
    });
  });

  test("falls back for errors that are not from the API", () => {
    const { set, setError } = recorder();
    expect(applyServerErrors(setError, new Error("Network down"))).toBe("Network down");
    expect(applyServerErrors(setError, "odd", "Could not save.")).toBe("Could not save.");
    expect(set).toEqual({});
  });
});

describe("digits", () => {
  test("keeps only digits, up to the limit", () => {
    expect(digits(10)("98-7654-3210x")).toBe("9876543210");
    expect(digits(6)("560 001 99")).toBe("560001");
  });
});
