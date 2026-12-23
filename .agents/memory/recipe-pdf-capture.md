---
name: Recipe PDF capture
description: Constraints of the html2canvas-based recipe PDF
---
The recipe PDF is a picture of the page, sliced into A4 pages.

**Why:** html2canvas ignores `mix-blend-mode`, and Tailwind's `img { display: block }` breaks its baseline measurement (all text shifts down, pills and footer get clipped). An override in the global stylesheet prevents this.

**How to apply:** Keep that override, use a white-background logo, and add any new unbreakable block type to the page-cut selector. Verify by downloading a real PDF, not by viewing the component.
