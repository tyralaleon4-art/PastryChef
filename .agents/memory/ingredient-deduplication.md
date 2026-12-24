---
name: Per-account ingredient deduplication
description: Product rules for merging migration-created ingredient copies without losing recipes.
---

Within a single account only, merge duplicate catalog entries by reassigning recipe and inventory references before removing the duplicate, within one transaction. Preserve recipe-row IDs, quantities and units.

**Why:** after restoring the shared catalog, the user reported duplicate ingredients on Render and required removal without losing recipes. Summing migration-cloned stock can double inventory.

**How to apply:** keep the selected record's metadata and stock without adding the duplicate's stock. Explain discarded differences before confirmation. Never treat the development database as evidence of Render's current data.

The user explicitly changed bulk merging to **same name, keep the newest entry**, including when prices, allergens, stock or other metadata differ. This supersedes the earlier identical-business-data-only rule. Matching units are still required; do not silently merge different units without converting recipe quantities.

**Why:** the user reported the identical-only operation did not handle their duplicates and chose “Zachowaj najnowszy wpis” after being warned about discarding older metadata.

**How to apply:** use creation time for newest, show kept/discarded differences and require batch confirmation, preserve recipe references and quantities, and refuse a stale batch instead of silently merging a changed selection.
