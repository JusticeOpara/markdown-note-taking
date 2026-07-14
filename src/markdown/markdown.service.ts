import { Injectable } from '@nestjs/common';
import MarkdownIt from 'markdown-it';
// @ts-ignore - no bundled types export path issue for some versions
import markdownItAnchor from 'markdown-it-anchor';
import hljs from 'highlight.js';

export interface TocEntry {
  level: number;
  text: string;
  slug: string;
}

export interface RenderResult {
  html: string;
  toc: TocEntry[];
}

@Injectable()
export class MarkdownService {
  private md: MarkdownIt;

  constructor() {
    this.md = new MarkdownIt({
      html: false, // don't allow raw HTML in notes, avoids stored-XSS in rendered output
      linkify: true,
      typographer: true,
      highlight: (code: string, lang: string): string => {
        if (lang && hljs.getLanguage(lang)) {
          try {
            const highlighted = hljs.highlight(code, { language: lang }).value;
            return `<pre class="hljs"><code class="language-${lang}">${highlighted}</code></pre>`;
          } catch {
            // fall through to escaped default below
          }
        }
        const escaped = this.md.utils.escapeHtml(code);
        return `<pre class="hljs"><code>${escaped}</code></pre>`;
      },
    });

    this.md.use(markdownItAnchor, {
      slugify: (s: string) =>
        s
          .toLowerCase()
          .trim()
          .replace(/[^\w\s-]/g, '')
          .replace(/\s+/g, '-'),
    });
  }

  /**
   * Renders markdown to sanitized-ish HTML and extracts a table of contents
   * from the heading tokens in a single parse pass.
   */
  render(markdown: string): RenderResult {
    const tokens = this.md.parse(markdown, {});
    const toc: TocEntry[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type === 'heading_open') {
        const level = Number(token.tag.replace('h', ''));
        const inline = tokens[i + 1];
        const text = inline ? inline.content : '';
        const slug =
          token.attrGet('id') ||
          text
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-');
        toc.push({ level, text, slug });
      }
    }

    const html = this.md.renderer.render(tokens, this.md.options, {});

    return { html, toc };
  }
}
