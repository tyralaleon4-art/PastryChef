---
name: Portable dependency resolution
description: External deployment compatibility after npm installs
---
Check package-lock.json after dependency changes for workspace-only package hosts.
**Why:** npm installs here can record internal URLs that Render cannot reach, even for optional native binaries.
**How to apply:** Keep approved versions and integrity hashes intact and normalize public npm tarball URLs to the standard registry for portability. Keep the workspace package firewall enabled.
