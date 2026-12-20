/** Plain text for React text children only. Never mount the store markup. */
export function readPublicStoreText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  let text = value;
  if (value.includes("<") || value.includes("&")) {
    // Template contents are inert. The HTML parser resolves entities exactly once.
    const template = document.createElement("template");
    template.innerHTML = value;
    const fragment = template.content;
    for (const node of fragment.querySelectorAll("script,style,noscript")) node.remove();
    for (const node of fragment.querySelectorAll("br,p,li,div")) node.after(" ");
    text = fragment.textContent ?? "";
  }
  return text.trim().slice(0, 1200) || undefined;
}
