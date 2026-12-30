"""The start of "Fontra Pak MCP", the program that AI agents such as Claude use.

It comes with Fontra Pak Desktop, and talks with the agent through its standard input
and output. The person decides in Fontra Pak whether it may do anything, and with
which fonts: see aiagents.py, and fontra-mcp in this repository.

It never loads Qt, and doesn't need Fontra Pak to be open.
"""

import pathlib
import sys

if __name__ == "__main__":
    if not getattr(sys, "frozen", False):
        folder = pathlib.Path(__file__).resolve().parent.parent / "fontra-mcp" / "src"
        sys.path.insert(0, str(folder))

    from fontra_mcp.server import main

    main(["--fontra-pak"])
