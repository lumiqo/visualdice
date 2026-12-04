import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts/package-plugin.py"


class PluginArchiveTest(unittest.TestCase):
    def test_portable_archive(self):
        endpoint = "https://example.invalid/visualdice/mcp"
        with TemporaryDirectory() as temp:
            output = Path(temp) / "plugin.zip"
            subprocess.run(
                [sys.executable, SCRIPT, endpoint, "--output", output],
                capture_output=True,
                check=True,
            )
            with ZipFile(output) as archive:
                self.assertIsNone(archive.testzip())
                self.assertEqual(
                    set(archive.namelist()),
                    {"plugin.json", "mcp.json", "skills/visualdice/SKILL.md"},
                )
                manifest = json.loads(archive.read("plugin.json"))
                self.assertEqual(manifest["name"], "visualdice")
                schema_root = "https://agent-plugins.org/schemas/1.0.0"
                self.assertEqual(manifest["$schema"], f"{schema_root}/plugin.schema.json")
                config = json.loads(archive.read("mcp.json"))
                self.assertEqual(config["$schema"], f"{schema_root}/mcp.schema.json")
                self.assertEqual(config["mcpServers"], {
                    "visualdice": {"type": "streamable-http", "url": endpoint}
                })
                skill = archive.read("skills/visualdice/SKILL.md").decode()
                self.assertRegex(skill, r"^---\nname: visualdice\ndescription: .+\n---\n")
                self.assertIn("`start_game`", skill)
                self.assertIn("`reveal`", skill)

    def test_rejects_urls_that_could_embed_credentials(self):
        with TemporaryDirectory() as temp:
            output = Path(temp) / "plugin.zip"
            for endpoint in [
                "https://user:pass@example.invalid/mcp",
                "https://example.invalid/mcp?token=secret",
                "https://example.invalid/mcp#fragment",
                "http://example.invalid/mcp",
            ]:
                with self.subTest(endpoint=endpoint):
                    result = subprocess.run(
                        [sys.executable, SCRIPT, endpoint, "--output", output],
                        capture_output=True,
                    )
                    self.assertNotEqual(result.returncode, 0)
                    self.assertFalse(output.exists())
