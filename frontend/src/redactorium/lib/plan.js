// Shared by the single-file page and batch mode: the starting plan for a set of findings, and
// the one boundary note a file earns (what the output will not contain, or cannot check).

export const isDocument = (parsed) => parsed.kind === "text" || parsed.kind === "docx-structured";

export function planFor(detection) {
  return detection.map((row) => ({
    key: row.key,
    mode: row.mode,
    index: row.index,
    header: row.header,
    detectorId: row.top?.detectorId || null,
    transform: row.suggested,
  }));
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (items) => (items.length < 3 ? items.join(" and ") : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`);

// One sentence or two, plain, about this file only. Null when there is nothing to say.
export function fileNotice(parsed) {
  const meta = parsed.meta || {};
  const notes = [];
  if (parsed.format === "csv") {
    notes.push("CSV cells that could run as spreadsheet formulas are exported as text with a leading apostrophe.");
  } else if (parsed.format === "xlsx" || parsed.format === "xls") {
    notes.push("The workbook keeps values only. Copy as CSV adds an apostrophe before text that could run as a formula.");
  }
  if (meta.headerless) {
    notes.push("The first row looked like data, not column names, so the columns are numbered and every row is checked.");
  }
  if (meta.sheetNames && meta.sheetNames.length > 1) {
    notes.push(`This workbook has ${meta.sheetNames.length} sheets. PII Redactorium reads “${meta.sheetName}”, and leaves out ${meta.sheetNames.filter(n => n !== meta.sheetName).join(", ")}.`);
  }
  if (parsed.format === "pdf") {
    notes.push("The exported PDF contains text only. It omits the original layout, images, and attachments. Review the exported PDF for text that was hidden in the original, such as white text or text covered by a black box.");
  }
  if (meta.cleaned) {
    const c = meta.cleaned;
    const dropped = [];
    if (c.comments) dropped.push(plural(c.comments, "comment"));
    if (c.trackedDeletions || c.trackedInsertions) dropped.push("the tracked changes (accepted as final)");
    if (c.propertiesCleared.length) dropped.push("the author and company details");
    if (c.dataPartsRemoved || c.documentVariables) dropped.push("hidden data fields");
    if (dropped.length) notes.push(`The output also drops ${list(dropped)}.`);
    if (c.hiddenText) notes.push("It has hidden text. It is treated like the rest, but you can't see it in Word to check it, and names in it are found only after a label like Name:.");
    if (c.unread && c.unread.length) notes.push(`PII Redactorium can't read inside ${list(c.unread)}, so they stay in the output as they are.`);
  }
  return notes.length ? notes.join(" ") : null;
}
