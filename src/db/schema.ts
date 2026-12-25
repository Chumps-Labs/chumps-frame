import { boolean, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { MessageBody, PictureRef } from "@/api/types";
import type { Storyboard } from "@/film/types";

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "string" }).notNull().defaultNow();

/** One conversation and the film that comes out of it. */
export const films = pgTable(
  "films",
  {
    id: text("id").primaryKey(),
    /** Random id kept in the visitor's browser. There are no accounts yet. */
    visitor: text("visitor").notNull(),
    name: text("name").notNull(),
    style: text("style").notNull(),
    format: text("format").notNull(),
    createdAt: at("created_at"),
    updatedAt: at("updated_at"),
  },
  (table) => [index("films_visitor_idx").on(table.visitor, table.updatedAt)],
);

const film = () =>
  text("film_id")
    .notNull()
    .references(() => films.id, { onDelete: "cascade" });

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    filmId: film(),
    body: jsonb("body").$type<MessageBody>().notNull(),
    createdAt: at("created_at"),
  },
  (table) => [index("messages_film_idx").on(table.filmId, table.createdAt)],
);

export const versions = pgTable(
  "versions",
  {
    id: text("id").primaryKey(),
    filmId: film(),
    number: integer("number").notNull(),
    why: text("why").notNull(),
    rendered: boolean("rendered").notNull().default(false),
    board: jsonb("board").$type<Storyboard>().notNull(),
    createdAt: at("created_at"),
  },
  (table) => [index("versions_film_idx").on(table.filmId, table.number)],
);

export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    filmId: film(),
    kind: text("kind").notNull(),
    use: text("use").notNull(),
    name: text("name").notNull(),
    link: text("link"),
    note: text("note").notNull().default(""),
    pictures: jsonb("pictures").$type<PictureRef[]>().notNull(),
    createdAt: at("created_at"),
  },
  (table) => [index("attachments_film_idx").on(table.filmId, table.createdAt)],
);
