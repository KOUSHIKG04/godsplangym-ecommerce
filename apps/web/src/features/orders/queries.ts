"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../shared/api/client.ts";
import type { Order } from "../../shared/types.ts";

export const orderKey = (id: string) => ["order", id] as const;

/** An order the visitor may see: their own, or a guest order whose key this browser holds. */
export function useOrder(id: string) {
  return useQuery({
    queryKey: orderKey(id),
    queryFn: () => api<Order>(`/orders/${id}`, { orderId: id }),
  });
}

/** Runs an order action (cancel, verify payment) and keeps the cached order in step. */
export function useOrderAction<T = void>(id: string, action: (input: T) => Promise<Order>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (order) => {
      client.setQueryData(orderKey(id), order);
      void client.invalidateQueries({ queryKey: ["my-orders"] });
    },
  });
}
