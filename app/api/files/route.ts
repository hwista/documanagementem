import fs from "fs";
import path from "path";
import { normalizePath } from "@/utils/pathUtils";
import { isMarkdownFile } from "@/utils/fileUtils";

const ROOT_DIR = path.join(process.cwd(), "docs", "wiki");

interface FileEntry {
  type: "file";
  name: string;
  path: string;
}

interface DirectoryEntry {
  type: "directory";
  name: string;
  path: string;
  children: (FileEntry | DirectoryEntry)[];
}

function readDirectory(dirPath: string): (FileEntry | DirectoryEntry)[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  return entries
    .map((entry) => {
      const fullPath = path.join(dirPath, entry.name);
      const relativePath = normalizePath(path.relative(ROOT_DIR, fullPath));

      if (entry.isDirectory()) {
        return {
          type: "directory" as const,
          name: entry.name,
          path: relativePath,
          children: readDirectory(fullPath),
        };
      }
      if (entry.isFile() && isMarkdownFile(entry.name)) {
        return { type: "file" as const, name: entry.name, path: relativePath };
      }
      return null;
    })
    .filter((item): item is FileEntry | DirectoryEntry => item !== null);
}

export async function GET() {
  try {
    const structure = readDirectory(ROOT_DIR);
    return Response.json(structure);
  } catch {
    return new Response("Failed to read directory", { status: 500 });
  }
}
