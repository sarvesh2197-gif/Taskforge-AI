/**
 * Generates a standard unified diff between two text strings.
 * Uses a bounded LCS algorithm to keep server latency predictable on large files.
 */
export function createUnifiedDiff(
  filePath: string,
  originalText: string,
  modifiedText: string,
  contextLines = 3
): string | undefined {
  const oldLines = originalText.replace(/\r\n/g, '\n').split('\n');
  const newLines = modifiedText.replace(/\r\n/g, '\n').split('\n');

  // Guard against excessive memory on very large files
  if (oldLines.length * newLines.length > 2_000_000) {
    return undefined;
  }

  const m = oldLines.length;
  const n = newLines.length;

  // Compute LCS table
  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  interface EditOp {
    type: 'equal' | 'delete' | 'insert';
    line: string;
    oldNum: number;
    newNum: number;
  }

  const ops: EditOp[] = [];
  let i = 0;
  let j = 0;
  let oldNum = 1;
  let newNum = 1;

  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      ops.push({ type: 'equal', line: oldLines[i], oldNum, newNum });
      i++;
      j++;
      oldNum++;
      newNum++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'delete', line: oldLines[i], oldNum, newNum });
      i++;
      oldNum++;
    } else {
      ops.push({ type: 'insert', line: newLines[j], oldNum, newNum });
      j++;
      newNum++;
    }
  }
  while (i < m) {
    ops.push({ type: 'delete', line: oldLines[i], oldNum, newNum });
    i++;
    oldNum++;
  }
  while (j < n) {
    ops.push({ type: 'insert', line: newLines[j], oldNum, newNum });
    j++;
    newNum++;
  }

  const hasChanges = ops.some((op) => op.type !== 'equal');
  if (!hasChanges) {
    return `--- a/${filePath}\n+++ b/${filePath}\n@@ -0,0 +0,0 @@\n (No textual changes detected)\n`;
  }

  // Group into hunks with surrounding context
  const hunks: Array<{ start: number; end: number }> = [];
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx].type !== 'equal') {
      const hunkStart = Math.max(0, idx - contextLines);
      const hunkEnd = Math.min(ops.length - 1, idx + contextLines);
      if (hunks.length > 0 && hunkStart <= hunks[hunks.length - 1].end + 1) {
        hunks[hunks.length - 1].end = hunkEnd;
      } else {
        hunks.push({ start: hunkStart, end: hunkEnd });
      }
    }
  }

  const output: string[] = [`--- a/${filePath}`, `+++ b/${filePath}`];

  for (const hunk of hunks) {
    const slice = ops.slice(hunk.start, hunk.end + 1);
    const oldCount = slice.filter((o) => o.type !== 'insert').length;
    const newCount = slice.filter((o) => o.type !== 'delete').length;
    const firstOld = slice.find((o) => o.type !== 'insert')?.oldNum ?? slice[0]?.oldNum ?? 1;
    const firstNew = slice.find((o) => o.type !== 'delete')?.newNum ?? slice[0]?.newNum ?? 1;

    output.push(`@@ -${firstOld},${oldCount} +${firstNew},${newCount} @@`);
    for (const op of slice) {
      if (op.type === 'equal') output.push(` ${op.line}`);
      else if (op.type === 'delete') output.push(`-${op.line}`);
      else output.push(`+${op.line}`);
    }
  }

  return output.join('\n') + '\n';
}
