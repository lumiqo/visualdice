#!/usr/bin/env python3
"""Build a portable Agent Plugins ZIP with a deployment-specific MCP URL."""

import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZIP_DEFLATED, ZipFile

SOURCE = Path(__file__).resolve().parent.parent / "plugin"


def endpoint(value):
    try:
        parsed = urlsplit(value)
        if (
            not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.port == 0
            or any(character.isspace() or ord(character) < 32 for character in value)
            or any(character in value for character in "?#\\")
        ):
            raise ValueError
        if parsed.scheme == "https":
            return value
        if parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}:
            return value
    except ValueError:
        pass
    raise argparse.ArgumentTypeError(
        "Use an HTTPS MCP URL or a loopback HTTP URL without credentials, query, or fragment."
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("endpoint", type=endpoint)
    parser.add_argument("--output", type=Path, default=Path("dist/visualdice.zip"))
    args = parser.parse_args()

    config = json.loads((SOURCE / "mcp.json").read_text(encoding="utf-8"))
    config["mcpServers"]["visualdice"]["url"] = args.endpoint

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(args.output, "w", compression=ZIP_DEFLATED) as archive:
        archive.write(SOURCE / "plugin.json", "plugin.json")
        archive.writestr("mcp.json", json.dumps(config, indent=2) + "\n")
        archive.write(SOURCE / "skills/visualdice/SKILL.md", "skills/visualdice/SKILL.md")
    print(f"Built {args.output}")


if __name__ == "__main__":
    main()
