"""Print the memory of an app that start-app.ps1 started, as one line of JSON.

    memory.py <out>

"used" is what Windows Task Manager shows (the private working set), "reserved" also
counts what Windows moved to disk. Both in MB. Needs psutil, which is in the venv.
"""

import json
import pathlib
import sys

import psutil

MB = 2**20


def kindOf(process, main):
    if process.pid == main.pid:
        return "main"
    arguments = process.cmdline()
    for argument in arguments:
        if argument.startswith("--type="):
            return argument.removeprefix("--type=")
    return "server" if any("multiprocessing" in a for a in arguments) else "other"


run = json.loads((pathlib.Path(sys.argv[1]) / "run.json").read_text(encoding="ascii"))
main = psutil.Process(run["pid"])
processes = []
for process in [main, *main.children(recursive=True)]:
    try:
        memory = process.memory_full_info()
        processes.append(
            {
                "kind": kindOf(process, main),
                "pid": process.pid,
                "used": round(memory.uss / MB),
                "reserved": round(memory.private / MB),
            }
        )
    except psutil.Error:
        pass  # It has just ended
print(json.dumps(processes))
