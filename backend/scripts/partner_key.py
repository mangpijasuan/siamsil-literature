#!/usr/bin/env python3
"""Make an API key for an application built on the Siamsil API (for example ZomiGPT).

    python3 backend/scripts/partner_key.py zomigpt --per-minute 600

Prints the key once (give it to the application, kept server-side, never in a browser or a repository) and the entry
to add to SIAMSIL_PARTNER_KEYS on the API (it holds only the key's SHA-256). To revoke a key, remove its entry.
"""
from __future__ import annotations

import argparse
import hashlib
import re
import secrets


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name", help="lower-case name, e.g. zomigpt")
    parser.add_argument("--per-minute", type=int, default=600, help="requests per minute per route group (default 600)")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,39}", args.name):
        parser.error("name: lower-case letters, digits and hyphens, up to 40 characters")
    if not 1 <= args.per_minute <= 100_000:
        parser.error("--per-minute must be between 1 and 100000")
    key = "sk_siamsil_" + secrets.token_urlsafe(32)
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    print(f"Key for {args.name} (shown once; send it as the X-Siamsil-Key header from the server):\n  {key}\n")
    print("Add to SIAMSIL_PARTNER_KEYS on the API (comma-separate several partners):")
    print(f"  {args.name}:{digest}:{args.per_minute}")


if __name__ == "__main__":
    main()
