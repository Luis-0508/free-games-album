// Applies a unified diff to the text of one file. Every context line has to match, otherwise it throws.
export function applyPatch(text, patch) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const source = patch.replaceAll('\r\n', '\n').split('\n');
  let shift = 0;
  let hunks = 0;
  for (let i = 0; i < source.length; i++) {
    const head = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(source[i]);
    if (!head) continue;
    let [before, after] = [Number(head[2] ?? 1), Number(head[3] ?? 1)];
    const [old, next] = [[], []];
    while (before > 0 || after > 0) {
      const line = source[++i] ?? '';
      const kind = line[0] ?? ' ';
      if (kind === '\\') continue;
      if (![' ', '-', '+'].includes(kind)) throw new Error('The patch is damaged');
      if (kind !== '+') { old.push(line.slice(1)); before--; }
      if (kind !== '-') { next.push(line.slice(1)); after--; }
    }
    const at = Number(head[1]) - 1 + shift;
    if (old.some((line, n) => lines[at + n] !== line)) throw new Error(`The patch does not fit at line ${head[1]}`);
    lines.splice(at, old.length, ...next);
    shift += next.length - old.length;
    hunks++;
  }
  if (!hunks) throw new Error('The patch is empty');
  return lines.join('\n');
}
