"use client";
import { useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { trackQuery, type TrackInput } from "@gods-plan/shared";
import type { output } from "zod";
import { Timeline } from "../components/Timeline.tsx";
import { api } from "../../../shared/api/client.ts";
import { digits } from "../../../shared/lib/forms.ts";
import { inr } from "../../../shared/lib/format.ts";
import { STATUS_LABEL } from "../../../shared/lib/orderLabels.ts";
import type { TrackedOrder } from "../../../shared/types.ts";

export default function Track() {
  const form = useForm<TrackInput, unknown, output<typeof trackQuery>>({
    resolver: zodResolver(trackQuery),
    defaultValues: { order: "", phone: "" },
  });
  const track = useMutation({
    mutationFn: ({ order, phone }: output<typeof trackQuery>) =>
      api<TrackedOrder>(
        `/track?order=${encodeURIComponent(order)}&phone=${encodeURIComponent(phone)}`,
      ),
  });
  const result = track.data;
  const { errors } = form.formState;
  const error =
    errors.order?.message ||
    errors.phone?.message ||
    (track.error ? track.error.message || "Order not found." : "");
  useEffect(() => {
    document.title = "Track order — Gods Plan Supplement";
  }, []);

  return (
    <>
      <div className="page-head">
        <div className="container">
          <span className="eyebrow">Help</span>
          <h1>TRACK YOUR ORDER</h1>
        </div>
      </div>
      <div
        className="container"
        style={{ paddingTop: 40, paddingBottom: 96, display: "grid", gap: 28, maxWidth: 760 }}
      >
        <form
          className="panel"
          style={{ display: "grid", gap: 16 }}
          onSubmit={form.handleSubmit((input) => track.mutate(input))}
          noValidate
        >
          <div className="grid-2">
            <div className="field">
              <label htmlFor="t-num">Order number</label>
              <input
                id="t-num"
                className="input"
                required
                placeholder="GP-261208-1234"
                {...form.register("order", { setValueAs: (v: string) => v.toUpperCase() })}
                onInput={(e) => {
                  e.currentTarget.value = e.currentTarget.value.toUpperCase();
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="t-phone">Mobile number used at checkout</label>
              <input
                id="t-phone"
                className="input"
                required
                inputMode="numeric"
                {...form.register("phone")}
                onInput={(e) => {
                  e.currentTarget.value = digits(10)(e.currentTarget.value);
                }}
              />
            </div>
          </div>
          {error && <p className="form-error">{error}</p>}
          <button
            className="btn btn--gold"
            disabled={track.isPending}
            style={{ justifySelf: "start" }}
          >
            {track.isPending ? "Finding…" : "Track order"}
          </button>
        </form>
        {result && (
          <section className="panel" style={{ display: "grid", gap: 18 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <h2 style={{ margin: 0 }}>{result.number}</h2>
              <span className={`status-pill ${result.status}`}>{STATUS_LABEL[result.status]}</span>
            </div>
            {result.status !== "cancelled" && result.status !== "pending_payment" && (
              <Timeline status={result.status} />
            )}
            <p className="muted" style={{ margin: 0 }}>
              {result.items.length} item(s) · {inr(result.total)} · delivering to {result.city}
            </p>
          </section>
        )}
      </div>
    </>
  );
}
