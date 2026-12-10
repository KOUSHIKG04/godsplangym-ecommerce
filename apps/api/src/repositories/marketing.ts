import type { ContactMessage, Subscriber } from "@gods-plan/shared";
import type { Db } from "../lib/db.ts";

export async function addSubscriber(db: Db, email: string): Promise<void> {
  await db`insert into subscribers (email) values (${email}) on conflict do nothing`;
}

export async function countSubscribers(db: Db): Promise<number> {
  const rows = await db<{ n: number }[]>`select count(*)::int as n from subscribers`;
  return rows[0]?.n ?? 0;
}

export async function listSubscribers(db: Db): Promise<Subscriber[]> {
  return db<Subscriber[]>`select email, created_at from subscribers order by created_at`;
}

export async function addMessage(db: Db, m: Omit<ContactMessage, "createdAt">): Promise<void> {
  await db`insert into contact_messages (id, name, email, message)
           values (${m.id}, ${m.name}, ${m.email}, ${m.message})`;
}

export async function listMessages(db: Db): Promise<ContactMessage[]> {
  return db<
    ContactMessage[]
  >`select id, name, email, message, created_at from contact_messages order by created_at`;
}
