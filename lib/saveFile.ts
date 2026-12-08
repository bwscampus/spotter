// Saving a file from the browser (the recap's game log, Jed, Dec 6: CSV).

/** Saves text as a file in the browser's downloads: nothing is sent anywhere. */
export function saveFile(content: string | Blob, name: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(typeof content === "string" ? new Blob([content], { type }) : content);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Downloads a file the server makes, and says whether it came. An error page
 * (signed out, gone) is never saved as the file. The name comes from the
 * server's Content-Disposition, else `fallback`.
 */
export async function downloadFrom(href: string, fallback: string): Promise<boolean> {
  try {
    const response = await fetch(href, { credentials: "same-origin" });
    if (!response.ok) return false;
    const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? fallback;
    saveFile(await response.blob(), name);
    return true;
  } catch {
    return false;
  }
}
