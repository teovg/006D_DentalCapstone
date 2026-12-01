/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

function invalidNativeChildren(file: string, text: string): string[] {
  const invalid: string[] = [];
  const structural = new Set(['View', 'ScrollView', 'Screen', 'Section', 'SheetScaffold']);
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const host = (node: ts.Node): string => {
    let parent: ts.Node | undefined = node.parent;
    while (parent) {
      if (ts.isJsxElement(parent)) return parent.openingElement.tagName.getText(source);
      parent = parent.parent;
    }
    return '';
  };
  const visit = (node: ts.Node) => {
    const rawExpression =
      ts.isJsxExpression(node) &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)) &&
      node.expression &&
      ((ts.isStringLiteral(node.expression) && node.expression.text.length > 0) ||
        ts.isNumericLiteral(node.expression));
    const rawText = ts.isJsxText(node) && node.text.trim().length > 0;
    if ((rawExpression || rawText) && structural.has(host(node))) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      invalid.push(`${file}:${line} raw text in ${host(node)}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return invalid;
}

it('detects the native crash without treating Text or input props as layout children', () => {
  expect(invalidNativeChildren('before.tsx', '<View><>{" "}</><View /></View>')).toHaveLength(1);
  expect(
    invalidNativeChildren('valid.tsx', '<View><Text>{" "}</Text><TextField placeholder={" "}/></View>'),
  ).toEqual([]);
});

it('active Porcelana screens never render explicit raw text under native layout hosts', () => {
  const root = join(__dirname, '..', '..', '..');
  const folders = [join(root, 'app'), join(root, 'src', 'ui', 'kit'), join(root, 'src', 'features')];
  const files = folders.flatMap((dir) => collectTsxFiles(dir));
  expect(files.length).toBeGreaterThan(0);
  const invalid = files.flatMap((file) =>
    invalidNativeChildren(relative(root, file), readFileSync(file, 'utf8')),
  );
  expect(invalid).toEqual([]);
});
