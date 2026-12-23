---
name: Drizzle nested relation queries
description: Why production plans load recipes in a separate query instead of one deep relational query
---
Do not nest recipes with sub-recipes under production plans in one Drizzle relational query.

**Why:** Drizzle builds table aliases from the relation path; beyond PostgreSQL's 63 characters they are truncated and collide, and the whole request fails (every plan screen returned 500). Type checks and the build do not catch it.

**How to apply:** When adding a relation level to a deep query, run it against the database; if the alias path is long, load that level with a second query.
