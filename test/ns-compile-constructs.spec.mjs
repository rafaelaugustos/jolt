import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import ts from '../benchmarks/angular-tools/node_modules/typescript/lib/typescript.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const src = join(root, 'src')
const outside = new Set([
  'web',
  'angular',
  'compiler',
  'react',
  'solid',
  'svelte',
  'vue',
  'desktop',
  'frameworks',
])
const nativeRoots = /^(android|androidx|java|org|com)\./

function nativeSources() {
  const files = []
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        if (dir !== src || !outside.has(name)) walk(path)
      } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) files.push(path)
    }
  }
  walk(src)
  return files
}

const unwrap = (node) => {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node)
  )
    node = node.expression
  return node
}

function parameterOf(identifier, rest) {
  for (let node = identifier.parent; node; node = node.parent) {
    if (!ts.isFunctionLike(node)) continue
    const found = node.parameters?.find(
      (p) =>
        (!rest || p.dotDotDotToken) &&
        ts.isIdentifier(p.name) &&
        p.name.text === identifier.text,
    )
    if (found) return found
  }
  return undefined
}

/**
 * Constructs `@nstudio/nativescript-compiler` refuses, or translates into code that does not
 * build, each with the plain form Jolt uses instead. See benchmarks/ns-compiled.md.
 */
function syntacticFindings(file) {
  const sf = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  )
  const findings = []
  const report = (node, rule) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
    findings.push(
      `${relative(root, file)}:${line + 1} ${rule}: ${node.getText(sf).replace(/\s+/g, ' ').slice(0, 80)}`,
    )
  }
  const visit = (node, insideFunction) => {
    if ((ts.isClassDeclaration(node) || ts.isClassExpression(node)) && insideFunction)
      report(node, 'declare the class at module level and pass what it captured')
    if ((ts.isCallExpression(node) || ts.isNewExpression(node)) && node.arguments) {
      const callee = node.expression.getText(sf)
      for (const argument of node.arguments) {
        if (!ts.isSpreadElement(argument)) continue
        if (nativeRoots.test(callee))
          report(argument, 'pass the native arguments one by one')
        else if (
          ts.isIdentifier(argument.expression) &&
          parameterOf(argument.expression, true) &&
          !(ts.isIdentifier(node.expression) && parameterOf(node.expression, false))
        )
          report(argument, 'forward named parameters instead of a rest parameter')
      }
      if (
        callee === 'Promise.all' &&
        node.arguments[0] &&
        ts.isArrayLiteralExpression(node.arguments[0]) &&
        node.arguments[0].elements.some(ts.isSpreadElement)
      )
        report(node, 'build the array of promises first')
    }
    if (
      ts.isCallExpression(node) &&
      node.questionDotToken &&
      nativeRoots.test(node.expression.getText(sf))
    )
      report(node, 'probe a native static method with nativeProbe()')
    if (
      ts.isTypeOfExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      nativeRoots.test(node.expression.getText(sf)) &&
      !node.expression.getText(sf).includes('?.') &&
      /^[a-z]/.test(node.expression.name.text)
    )
      report(node, 'probe a native static method with nativeProbe()')
    if (ts.isPropertyAccessExpression(node) && node.getText(sf) === 'Utils.layout')
      report(node, "import { layout } from '@nativescript/core/utils/layout-helper'")
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'extend' &&
      node.arguments.length === 2 &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      const receiver = unwrap(node.expression.expression)
      if (!ts.isIdentifier(receiver) || !/^[A-Z]/.test(receiver.text))
        report(node, 'call extend() on the native class itself')
    }
    const nested = insideFunction || (ts.isFunctionLike(node) && !ts.isClassLike(node))
    ts.forEachChild(node, (child) => visit(child, ts.isClassLike(node) ? false : nested))
  }
  visit(sf, false)
  return findings
}

/** Java interface methods with overloads need declared parameter types to pick one. */
function overloadFindings(files) {
  const candidates = files.filter((file) =>
    /new (android|androidx|java)\.[\w.]+\(\s*\{/.test(readFileSync(file, 'utf8')),
  )
  const program = ts.createProgram(
    [...candidates, join(root, 'node_modules/@nativescript/types-android/index.d.ts')],
    {
      noEmit: true,
      noResolve: false,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2023.d.ts'],
      types: [],
    },
  )
  const checker = program.getTypeChecker()
  const findings = []
  for (const sf of program.getSourceFiles()) {
    if (!candidates.includes(sf.fileName)) continue
    const visit = (node) => {
      if (
        ts.isNewExpression(node) &&
        /^(android|androidx|java)\./.test(node.expression.getText(sf)) &&
        node.arguments?.[0] &&
        ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        const literal = node.arguments[0]
        const contract = checker.getContextualType(literal)
        for (const member of literal.properties) {
          const fn = ts.isMethodDeclaration(member)
            ? member
            : ts.isPropertyAssignment(member) &&
                (ts.isArrowFunction(member.initializer) ||
                  ts.isFunctionExpression(member.initializer))
              ? member.initializer
              : undefined
          if (!fn || !member.name || !contract) continue
          const property = contract.getProperty(member.name.getText(sf))
          if (!property) continue
          const signatures = checker
            .getTypeOfSymbolAtLocation(property, literal)
            .getCallSignatures()
          if (signatures.length < 2) continue
          if (!fn.parameters.length || fn.parameters.some((p) => !p.type)) {
            const { line } = sf.getLineAndCharacterOfPosition(member.getStart(sf))
            findings.push(
              `${relative(root, sf.fileName)}:${line + 1} declare the parameter types of the overloaded ${member.name.getText(sf)}`,
            )
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return findings
}

describe('code read by @nstudio/nativescript-compiler', () => {
  const files = nativeSources()

  it('avoids the constructs a compiled release refuses', () => {
    expect(files.flatMap(syntacticFindings)).toEqual([])
  }, 60_000)

  it('declares parameter types on overloaded Java interface methods', () => {
    expect(overloadFindings(files)).toEqual([])
  }, 60_000)
})
