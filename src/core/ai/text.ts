// Cloud models often reply with Markdown. Show clean plain text instead (also cleans older saved answers).
export function stripMarkdown(s: string | null | undefined): string {
  return (s ?? '').replace(/\*\*(.+?)\*\*/gs, '$1').replace(/__(.+?)__/gs, '$1').replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|[.,;:!?]|$)/g, '$1$2').replace(/`+/g, '').replace(/^#{1,6}\s+/gm, '').trim();
}
