import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { ExportFormat, fetchExport } from "../api/client";
import { isTauri } from "./runtime";

export async function exportEntry(
  id: string,
  format: ExportFormat,
): Promise<"saved" | "cancelled"> {
  const exported = await fetchExport(id, format);

  if (isTauri()) {
    const path = await save({
      defaultPath: exported.filename,
      filters: [
        {
          name: format === "json" ? "JSON" : "Markdown",
          extensions: [format === "json" ? "json" : "md"],
        },
      ],
    });
    if (!path) return "cancelled";
    await writeTextFile(path, exported.content);
    return "saved";
  }

  const url = URL.createObjectURL(
    new Blob([exported.content], { type: exported.contentType }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = exported.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return "saved";
}
