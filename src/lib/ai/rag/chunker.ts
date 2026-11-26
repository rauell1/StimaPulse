export interface MarkdownChunk {
  content: string;
  section: string | null;
}

const DEFAULT_MAX_CHARS = 4_000;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;

interface MarkdownBlock {
  content: string;
  isTable: boolean;
}

function isTableLine(line: string) {
  return line.trimStart().startsWith("|");
}

function isMarkdownTable(lines: string[]) {
  return lines.length >= 2 && isTableLine(lines[0]) && TABLE_SEPARATOR.test(lines[1]);
}

function splitTextBlock(block: string, maxChars: number): string[] {
  if (block.length <= maxChars) return [block];
  const pieces: string[] = [];
  let current = "";
  for (const word of block.split(/(\s+)/)) {
    if (!word) continue;
    if (word.length > maxChars) {
      if (current) pieces.push(current.trim());
      current = "";
      for (let offset = 0; offset < word.length; offset += maxChars) {
        pieces.push(word.slice(offset, offset + maxChars));
      }
      continue;
    }
    if (current.length + word.length > maxChars && current.trim()) {
      pieces.push(current.trim());
      current = "";
    }
    current += word;
  }
  if (current.trim()) pieces.push(current.trim());
  return pieces;
}

function splitTable(block: string, maxChars: number): string[] {
  const lines = block.split("\n");
  if (!isMarkdownTable(lines) || block.length <= maxChars) return [block];
  const header = lines.slice(0, 2);
  const rows = lines.slice(2);
  const pieces: string[] = [];
  let current = [...header];
  for (const row of rows) {
    const next = [...current, row];
    if (current.length > header.length && next.join("\n").length > maxChars) {
      pieces.push(current.join("\n"));
      current = [...header, row];
    } else {
      current = next;
    }
  }
  if (current.length > header.length || pieces.length === 0) pieces.push(current.join("\n"));
  return pieces;
}

function markdownBlocks(markdown: string, maxChars: number): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let current: string[] = [];
  let inTable = false;
  const flush = () => {
    const content = current.join("\n").trim();
    if (content) blocks.push({ content, isTable: isMarkdownTable(current) });
    current = [];
    inTable = false;
  };

  for (const line of lines) {
    if (!line.trim()) {
      if (inTable) current.push(line);
      else flush();
      continue;
    }
    if (inTable && !isTableLine(line)) flush();
    if (!inTable && isTableLine(line) && current.length) flush();
    current.push(line);
    inTable = isTableLine(line);
  }
  flush();
  return blocks.flatMap((block) =>
    (block.isTable ? splitTable(block.content, maxChars) : splitTextBlock(block.content, maxChars))
      .map((content) => ({ content, isTable: block.isTable }))
  );
}

export function chunkMarkdown(markdown: string, maxChars = DEFAULT_MAX_CHARS): MarkdownChunk[] {
  if (!Number.isInteger(maxChars) || maxChars < 200 || maxChars > 20_000) {
    throw new Error("Chunk size must be an integer from 200 to 20000 characters.");
  }
  const blocks = markdownBlocks(markdown, maxChars);
  const chunks: MarkdownChunk[] = [];
  let section: string | null = null;
  let content = "";
  const flush = () => {
    if (content.trim()) chunks.push({ content: content.trim(), section });
    content = "";
  };

  for (const block of blocks) {
    const heading = block.content.match(/^#{1,6}\s+(.+)$/m)?.[1]?.trim() ?? null;
    if (heading) {
      flush();
      section = heading;
    }
    const next = content ? `${content}\n\n${block.content}` : block.content;
    if (next.length > maxChars && content) flush();
    content = content ? `${content}\n\n${block.content}` : block.content;
  }
  flush();
  return chunks;
}
