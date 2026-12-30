"""A small store for snapshots of a set of files, in the format of Git.

It is a bare Git repository with a pack file per snapshot and a ref per version, so
`git log`, `git fsck` and so on can read it. It is written without Git, or a library
for it, because people who draw fonts don't have Git installed.
"""

from __future__ import annotations

import hashlib
import os
import pathlib
import re
import secrets
import struct
import zlib
from collections.abc import Callable, Iterable, Iterator
from contextlib import suppress
from dataclasses import dataclass

_objectTypes = {"commit": 1, "tree": 2, "blob": 3}
_objectTypeNames = {v: k for k, v in _objectTypes.items()}

_configText = """\
[core]
\trepositoryformatversion = 0
\tfilemode = false
\tbare = true
\tautocrlf = false
"""

# These are compressed already
_compressedSuffixes = {".png", ".jpg", ".jpeg"}


class GitStoreError(Exception):
    pass


@dataclass(kw_only=True, frozen=True)
class Commit:
    tree: str
    timestamp: int
    timezone: str
    message: str


def objectID(objectType: str, data: bytes) -> str:
    return hashlib.sha1(
        b"%s %d\0" % (objectType.encode(), len(data)) + data
    ).hexdigest()


class GitStore:
    def __init__(self, path: pathlib.Path) -> None:
        self.path = pathlib.Path(path)
        self.packDir = self.path / "objects" / "pack"
        self.refsDir = self.path / "refs" / "versions"
        self._locations: dict[str, tuple[pathlib.Path, int]] | None = None

    def exists(self) -> bool:
        return (self.path / "HEAD").is_file()

    def create(self) -> None:
        for folder in [
            self.packDir,
            self.path / "objects" / "info",
            self.path / "refs" / "heads",
            self.refsDir,
        ]:
            folder.mkdir(parents=True, exist_ok=True)
        writeFileSafely(self.path / "config", _configText.encode())
        writeFileSafely(self.path / "HEAD", b"ref: refs/heads/main\n")

    # Refs

    def getRefs(self) -> dict[str, str]:
        if not self.refsDir.is_dir():
            return {}
        refs = {}
        for path in self.refsDir.iterdir():
            if path.is_file() and not path.name.endswith(".tmp"):
                sha = path.read_text(encoding="ascii", errors="replace").strip()
                if re.fullmatch(r"[0-9a-f]{40}", sha) and self.hasObject(sha):
                    refs[path.name] = sha
        return refs

    def setRef(self, name: str, sha: str) -> None:
        self.refsDir.mkdir(parents=True, exist_ok=True)
        writeFileSafely(self.refsDir / name, sha.encode() + b"\n")

    def deleteRef(self, name: str) -> None:
        (self.refsDir / name).unlink(missing_ok=True)

    # Reading objects

    @property
    def locations(self) -> dict[str, tuple[pathlib.Path, int]]:
        if self._locations is None:
            locations = {}
            for indexPath in sorted(self.packDir.glob("*.idx")):
                packPath = indexPath.with_suffix(".pack")
                if packPath.is_file():
                    for sha, offset in _readPackIndex(indexPath.read_bytes()):
                        locations[sha] = (packPath, offset)
            self._locations = locations
        return self._locations

    def hasObject(self, sha: str) -> bool:
        return sha in self.locations

    def readObject(self, sha: str, expectedType: str) -> bytes:
        try:
            packPath, offset = self.locations[sha]
        except KeyError:
            raise GitStoreError(f"object {sha} is missing")
        with packPath.open("rb") as file:
            file.seek(offset)
            byte = file.read(1)[0]
            objectType = _objectTypeNames.get((byte >> 4) & 7)
            while byte & 0x80:
                byte = file.read(1)[0]
            decompressor = zlib.decompressobj()
            chunks = []
            while not decompressor.eof:
                chunk = file.read(65536)
                if not chunk:
                    raise GitStoreError(f"object {sha} is incomplete")
                chunks.append(decompressor.decompress(chunk))
        data = b"".join(chunks)
        if objectType != expectedType or objectID(expectedType, data) != sha:
            raise GitStoreError(f"object {sha} is damaged")
        return data

    def readCommit(self, sha: str) -> Commit:
        text = self.readObject(sha, "commit").decode("utf-8", errors="replace")
        header, _, message = text.partition("\n\n")
        fields = dict(line.split(" ", 1) for line in header.splitlines())
        *_, timestamp, timezone = fields["committer"].split(" ")
        return Commit(
            tree=fields["tree"],
            timestamp=int(timestamp),
            timezone=timezone,
            message=message.rstrip("\n"),
        )

    def readTree(self, sha: str) -> dict[str, str]:
        """Return a dict with a path and a blob ID for each file."""
        files = {}
        for isFolder, name, entrySHA in self._iterTree(sha):
            if isFolder:
                for subName, blobSHA in self.readTree(entrySHA).items():
                    files[f"{name}/{subName}"] = blobSHA
            else:
                files[name] = entrySHA
        return files

    def _iterTree(self, sha: str) -> Iterator[tuple[bool, str, str]]:
        data = self.readObject(sha, "tree")
        index = 0
        while index < len(data):
            nameEnd = data.index(b"\0", index)
            mode, name = data[index:nameEnd].split(b" ", 1)
            index = nameEnd + 21
            yield mode == b"40000", name.decode("utf-8"), data[
                nameEnd + 1 : index
            ].hex()

    def readBlob(self, sha: str) -> bytes:
        return self.readObject(sha, "blob")

    # Writing

    def addCommit(
        self,
        files: dict[str, str],
        readFile: Callable[[str], bytes],
        *,
        timestamp: int,
        timezone: str,
        message: str,
    ) -> str:
        """Store a snapshot. `files` has a path and a blob ID for each file."""
        with _PackWriter(self.packDir) as writer:
            for path, sha in files.items():
                if self.hasObject(sha) or sha in writer.offsets:
                    continue
                level = (
                    0
                    if pathlib.PurePosixPath(path).suffix in _compressedSuffixes
                    else 6
                )
                if writer.add("blob", readFile(path), level) != sha:
                    raise GitStoreError(f"file changed while it was read: {path}")
            treeSHA = self._addTree(writer, _nestFiles(files))
            commitSHA = self._addCommitObject(
                writer, treeSHA, timestamp, timezone, message
            )
        self._addLocations(writer)
        return commitSHA

    def replaceMessage(self, sha: str, message: str) -> str:
        commit = self.readCommit(sha)
        with _PackWriter(self.packDir) as writer:
            newSHA = self._addCommitObject(
                writer, commit.tree, commit.timestamp, commit.timezone, message
            )
        self._addLocations(writer)
        return newSHA

    def _addCommitObject(self, writer, treeSHA, timestamp, timezone, message) -> str:
        who = f"Fontra <fontra@localhost> {timestamp} {timezone}"
        data = f"tree {treeSHA}\nauthor {who}\ncommitter {who}\n\n{message}\n"
        return self._addObject(writer, "commit", data.encode("utf-8"))

    def _addTree(self, writer, tree: dict) -> str:
        entries = []
        for name, value in tree.items():
            nameBytes = name.encode("utf-8")
            if isinstance(value, dict):
                sha = self._addTree(writer, value)
                entries.append((nameBytes + b"/", b"40000 " + nameBytes, sha))
            else:
                entries.append((nameBytes, b"100644 " + nameBytes, value))
        data = b"".join(
            entry + b"\0" + bytes.fromhex(sha) for _, entry, sha in sorted(entries)
        )
        return self._addObject(writer, "tree", data)

    def _addObject(self, writer, objectType: str, data: bytes) -> str:
        sha = objectID(objectType, data)
        if not self.hasObject(sha) and sha not in writer.offsets:
            writer.add(objectType, data)
        return sha

    def _addLocations(self, writer: _PackWriter) -> None:
        if writer.packPath is not None:
            for sha, offset in writer.offsets.items():
                self.locations[sha] = (writer.packPath, offset)

    # Cleaning up

    def countPacks(self) -> int:
        return len(list(self.packDir.glob("*.pack")))

    def cleanUp(self) -> None:
        """Put everything that is still in use in a single pack, and drop the rest."""
        oldPaths = [*self.packDir.glob("*.pack"), *self.packDir.glob("*.idx")]
        with _PackWriter(self.packDir) as writer:
            for commitSHA in self.getRefs().values():
                self._copyObject(writer, "commit", commitSHA)
                self._copyTree(writer, self.readCommit(commitSHA).tree)
        # The new pack is complete, so now it is safe to delete the old ones
        self._locations = None
        for path in oldPaths:
            if writer.packPath is None or path.stem != writer.packPath.stem:
                # On Windows, a virus scanner can be in the way: next time, then
                with suppress(OSError):
                    path.unlink()
        for path in self.packDir.glob("*.tmp"):
            with suppress(OSError):
                path.unlink()

    def _copyTree(self, writer, treeSHA: str) -> None:
        if treeSHA in writer.offsets:
            return
        self._copyObject(writer, "tree", treeSHA)
        for isFolder, name, sha in self._iterTree(treeSHA):
            if isFolder:
                self._copyTree(writer, sha)
            else:
                isCompressed = pathlib.PurePosixPath(name).suffix in _compressedSuffixes
                self._copyObject(writer, "blob", sha, 0 if isCompressed else 6)

    def _copyObject(self, writer, objectType: str, sha: str, level=6) -> None:
        if sha not in writer.offsets:
            writer.add(objectType, self.readObject(sha, objectType), level)


class _PackWriter:
    """Writes pack-….pack and pack-….idx, or nothing at all if something fails."""

    def __init__(self, folder: pathlib.Path) -> None:
        self.folder = folder
        self.offsets: dict[str, int] = {}
        self.packPath: pathlib.Path | None = None
        self._checksums: dict[str, int] = {}

    def __enter__(self) -> _PackWriter:
        self.folder.mkdir(parents=True, exist_ok=True)
        self._tmpPath = self.folder / f"{secrets.token_hex(8)}.tmp"
        self._file = self._tmpPath.open("w+b")
        self._file.write(b"PACK" + struct.pack(">II", 2, 0))
        return self

    def add(self, objectType: str, data: bytes, level: int = 6) -> str:
        sha = objectID(objectType, data)
        size = len(data)
        byte = (_objectTypes[objectType] << 4) | (size & 15)
        size >>= 4
        header = bytearray()
        while size:
            header.append(byte | 0x80)
            byte = size & 0x7F
            size >>= 7
        header.append(byte)
        entry = bytes(header) + zlib.compress(data, level)
        self.offsets[sha] = self._file.tell()
        self._checksums[sha] = zlib.crc32(entry)
        self._file.write(entry)
        return sha

    def __exit__(self, excType, exc, tb) -> None:
        try:
            if excType is None and self.offsets:
                self._finish()
        finally:
            self._file.close()
            self._tmpPath.unlink(missing_ok=True)

    def _finish(self) -> None:
        self._file.seek(8)
        self._file.write(struct.pack(">I", len(self.offsets)))
        self._file.seek(0)
        checksum = hashlib.sha1()
        while chunk := self._file.read(1 << 20):
            checksum.update(chunk)
        packSHA = checksum.digest()
        self._file.write(packSHA)
        if self._file.tell() >= 1 << 31:
            raise GitStoreError("the font is too large to save versions of")
        self._file.flush()
        os.fsync(self._file.fileno())
        self._file.close()

        packPath = self.folder / f"pack-{packSHA.hex()}.pack"
        os.replace(self._tmpPath, packPath)
        # A pack only counts once it has an index, so that goes last
        writeFileSafely(packPath.with_suffix(".idx"), self._buildIndex(packSHA))
        self.packPath = packPath

    def _buildIndex(self, packSHA: bytes) -> bytes:
        shas = sorted(self.offsets)
        counts = [0] * 256
        for sha in shas:
            counts[int(sha[:2], 16)] += 1
        fanOut, total = [], 0
        for count in counts:
            total += count
            fanOut.append(total)
        index = b"".join(
            [
                b"\377tOc" + struct.pack(">I", 2),
                struct.pack(">256I", *fanOut),
                b"".join(bytes.fromhex(sha) for sha in shas),
                b"".join(struct.pack(">I", self._checksums[sha]) for sha in shas),
                b"".join(struct.pack(">I", self.offsets[sha]) for sha in shas),
                packSHA,
            ]
        )
        return index + hashlib.sha1(index).digest()


def _readPackIndex(data: bytes) -> Iterator[tuple[str, int]]:
    if (
        data[:8] != b"\377tOc\0\0\0\2"
        or hashlib.sha1(data[:-20]).digest() != data[-20:]
    ):
        return
    count = struct.unpack_from(">I", data, 8 + 255 * 4)[0]
    shaStart = 8 + 256 * 4
    offsetStart = shaStart + count * 24
    for i in range(count):
        sha = data[shaStart + i * 20 : shaStart + i * 20 + 20].hex()
        yield sha, struct.unpack_from(">I", data, offsetStart + i * 4)[0]


def _nestFiles(files: Iterable[str] | dict[str, str]) -> dict:
    tree: dict = {}
    for path, sha in dict(files).items():
        *folders, name = path.split("/")
        folder = tree
        for folderName in folders:
            folder = folder.setdefault(folderName, {})
        folder[name] = sha
    return tree


def writeFileSafely(path: pathlib.Path, data: bytes) -> None:
    """Write a file so that a crash leaves either the old or the new contents."""
    tmpPath = path.with_name(f"{path.name}.{secrets.token_hex(4)}.tmp")
    try:
        with tmpPath.open("wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        os.replace(tmpPath, path)
    finally:
        tmpPath.unlink(missing_ok=True)
