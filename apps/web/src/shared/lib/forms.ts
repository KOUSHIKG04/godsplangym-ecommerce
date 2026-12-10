import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "../api/client.ts";

/**
 * Puts the API's per-field messages ("address.pincode": "...") on the form's own fields and returns
 * the message to show above the submit button.
 */
export function applyServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (!(error instanceof ApiError)) return error instanceof Error ? error.message : fallback;
  for (const [field, message] of Object.entries(error.fields)) {
    setError(field as Path<T>, { type: "server", message });
  }
  return error.message || fallback;
}

/** Keeps only digits, up to `max`: for phone and PIN code inputs. */
export const digits = (max: number) => (value: string) => value.replace(/\D/g, "").slice(0, max);
