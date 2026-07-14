import { Injectable } from '@nestjs/common';
// write-good has no bundled types; we declare a minimal shape ourselves.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const writeGood = require('write-good');

export interface GrammarIssue {
  type: 'style' | 'grammar';
  reason: string;
  text: string;
  index: number;
  offset: number;
}

export interface GrammarCheckResult {
  issueCount: number;
  issues: GrammarIssue[];
}

@Injectable()
export class GrammarService {
  /**
   * Runs the note content through:
   *  1. write-good — passive voice, weasel words, adverbs, clichés, wordiness.
   *  2. A handful of custom regex-based rules for common mechanical mistakes
   *     (repeated words, double spacing, missing capitalization).
   *
   * Everything runs locally/offline, so there's no external API dependency
   * or rate limit to worry about beyond our own throttling.
   */
  check(content: string): GrammarCheckResult {
    const issues: GrammarIssue[] = [];

    const styleSuggestions: Array<{ index: number; offset: number; reason: string }> =
      writeGood(content);

    for (const suggestion of styleSuggestions) {
      issues.push({
        type: 'style',
        reason: suggestion.reason,
        text: content.substr(suggestion.index, suggestion.offset),
        index: suggestion.index,
        offset: suggestion.offset,
      });
    }

    issues.push(...this.findRepeatedWords(content));
    issues.push(...this.findDoubleSpaces(content));
    issues.push(...this.findMissingCapitalization(content));

    // Sort by position so a frontend can render them in document order.
    issues.sort((a, b) => a.index - b.index);

    return { issueCount: issues.length, issues };
  }

  private findRepeatedWords(content: string): GrammarIssue[] {
    const issues: GrammarIssue[] = [];
    const regex = /\b(\w+)\s+\1\b/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      issues.push({
        type: 'grammar',
        reason: `Repeated word: "${match[1]}"`,
        text: match[0],
        index: match.index,
        offset: match[0].length,
      });
    }
    return issues;
  }

  private findDoubleSpaces(content: string): GrammarIssue[] {
    const issues: GrammarIssue[] = [];
    const regex = /\S( {2,})\S/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const spaceIndex = match.index + 1;
      issues.push({
        type: 'grammar',
        reason: 'Multiple consecutive spaces',
        text: match[1],
        index: spaceIndex,
        offset: match[1].length,
      });
    }
    return issues;
  }

  private findMissingCapitalization(content: string): GrammarIssue[] {
    const issues: GrammarIssue[] = [];
    // Looks for ". lowercase letter" patterns (end of sentence not capitalized)
    const regex = /([.!?])\s+([a-z])/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const letterIndex = match.index + match[0].length - 1;
      issues.push({
        type: 'grammar',
        reason: 'Sentence should start with a capital letter',
        text: match[2],
        index: letterIndex,
        offset: 1,
      });
    }
    return issues;
  }
}
