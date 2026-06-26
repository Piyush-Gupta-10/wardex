'use strict';

const fs = require('fs');
const path = require('path');
const { getParser, getLang, isRegexLang } = require('../parsers/index');
const { dbg } = require('./debug');

const BARREL_EXTS = ['.ts', '.tsx', '.js', '.jsx'];

function _resolveBarrel(rawSrc, fromFile) {
  if (!rawSrc.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), rawSrc);
  if (path.extname(base)) return fs.existsSync(base) ? base : null;
  for (const ext of BARREL_EXTS) {
    if (fs.existsSync(base + ext)) return base + ext;
    const idx = path.join(base, 'index' + ext);
    if (fs.existsSync(idx)) return idx;
  }
  return null;
}

// ─── Dart (regex — WASM grammar ABI incompatible) ─────────────────────────

function _normalizeDartSrc(src) {
  // Collapse newlines inside parentheses so multi-line params match the regex
  let result = '';
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    result += (depth > 0 && (c === '\n' || c === '\r')) ? ' ' : c;
  }
  return result;
}

function extractDartSurface(src) {
  const functions = [];
  const exports = [];
  const normalized = _normalizeDartSrc(src);
  const FN_RE = /^\s*(?:@\w+\s*)*(?:(?:static|async|external|abstract|const)\s+)*(?:[\w<>?,\s]+?)\s+([\w$]+)\s*\(([^)]*)\)(?:\s*async\*?)?\s*[{=]/gm;
  let m;
  while ((m = FN_RE.exec(normalized)) !== null) {
    const name = m[1];
    if (/^(if|for|while|switch|catch|new|return|class|import|export|await|throw)$/.test(name)) continue;
    functions.push({ name, params: `(${m[2].trim()})`, returnType: '' });
    if (!name.startsWith('_')) exports.push(name);
  }
  return { functions, exports, lineCount: src.split('\n').length };
}

// ─── JS / TS / TSX ────────────────────────────────────────────────────────

const VAR_FN_TYPES = new Set(['arrow_function', 'function_expression']);

function classMethodsOf(bodyNode, functions) {
  if (!bodyNode) return;
  for (let i = 0; i < bodyNode.childCount; i++) {
    const m = bodyNode.child(i);
    if (m.type !== 'method_definition') continue;
    const name = m.childForFieldName('name')?.text;
    if (name && name !== 'constructor' && !name.startsWith('#')) {
      functions.push({ name, params: m.childForFieldName('parameters')?.text || '()', returnType: '' });
    }
  }
}

function varDeclFunctions(node, functions, exportList) {
  for (let i = 0; i < node.childCount; i++) {
    const decl = node.child(i);
    if (decl.type !== 'variable_declarator') continue;
    const val = decl.childForFieldName('value');
    const name = decl.childForFieldName('name')?.text;
    if (!name) continue;
    if (val && VAR_FN_TYPES.has(val.type)) {
      functions.push({ name, params: val.childForFieldName('parameters')?.text || '()', returnType: '' });
      if (exportList) exportList.push(name);
    } else if (exportList) {
      exportList.push(name);
    }
  }
}

function extractCJSExports(src, exports) {
  const objRe = /module\.exports\s*=\s*\{([^}]+)\}/g;
  let m;
  while ((m = objRe.exec(src)) !== null) {
    const content = m[1] + '}';
    const nameRe = /\b([a-zA-Z_$][\w$]*)\s*(?:[:,}])/g;
    let nm;
    while ((nm = nameRe.exec(content)) !== null) {
      const n = nm[1];
      if (n !== 'function' && !exports.includes(n)) exports.push(n);
    }
  }
  const propRe = /(?:module\.exports|exports)\.([a-zA-Z_$][\w$]*)\s*=/g;
  while ((m = propRe.exec(src)) !== null) {
    if (!exports.includes(m[1])) exports.push(m[1]);
  }
}

function processExportStatement(node, functions, exports) {
  const decl = node.childForFieldName('declaration');
  if (decl) {
    if (decl.type === 'function_declaration') {
      const name = decl.childForFieldName('name')?.text;
      if (name) {
        functions.push({ name, params: decl.childForFieldName('parameters')?.text || '()', returnType: '' });
        exports.push(name);
      }
    } else if (decl.type === 'lexical_declaration' || decl.type === 'variable_declaration') {
      varDeclFunctions(decl, functions, exports);
    } else if (decl.type === 'class_declaration' || decl.type === 'abstract_class_declaration') {
      const name = decl.childForFieldName('name')?.text;
      if (name) exports.push(name);
      classMethodsOf(decl.childForFieldName('body'), functions);
    } else {
      const name = decl.childForFieldName('name')?.text;
      if (name) exports.push(name);
    }
  }
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    if (child.type !== 'export_clause') continue;
    for (let j = 0; j < child.childCount; j++) {
      const spec = child.child(j);
      if (spec.type !== 'export_specifier') continue;
      const exported = (spec.childForFieldName('alias') || spec.childForFieldName('name'))?.text;
      if (exported) exports.push(exported);
    }
  }
}

function _isStarExport(node) {
  // export * from '...' or export * as ns from '...'
  // Distinguished from export { foo } (has export_clause) and export function (has declaration)
  if (node.childForFieldName('declaration')) return false;
  for (let i = 0; i < node.childCount; i++) {
    if (node.child(i).type === 'export_clause') return false;
  }
  for (let i = 0; i < node.childCount; i++) {
    if (node.child(i).type === 'string') return true;
  }
  return false;
}

function _getExportSrc(node) {
  for (let i = 0; i < node.childCount; i++) {
    if (node.child(i).type === 'string') return node.child(i).text.replace(/['"]/g, '');
  }
  return null;
}

function _getNamespaceAlias(node) {
  // export * as ns from '...'
  for (let i = 0; i < node.childCount; i++) {
    const c = node.child(i);
    if (c.type === 'namespace_export') {
      for (let j = 0; j < c.childCount; j++) {
        const ch = c.child(j);
        if (ch.type === 'identifier') return ch.text;
      }
    }
  }
  return null;
}

// Returns array of raw star-reexport sources to resolve after extraction
function extractJSTS(rootNode, src, lang, functions, exports) {
  const starSources = [];
  for (let i = 0; i < rootNode.childCount; i++) {
    const node = rootNode.child(i);
    const t = node.type;
    if (t === 'function_declaration') {
      const name = node.childForFieldName('name')?.text;
      if (name) functions.push({ name, params: node.childForFieldName('parameters')?.text || '()', returnType: '' });
    } else if (t === 'lexical_declaration' || t === 'variable_declaration') {
      varDeclFunctions(node, functions, null);
    } else if (t === 'class_declaration' || t === 'abstract_class_declaration') {
      classMethodsOf(node.childForFieldName('body'), functions);
    } else if (t === 'export_statement') {
      if (_isStarExport(node)) {
        const ns = _getNamespaceAlias(node);
        if (ns) {
          exports.push(ns); // export * as ns → track ns, don't traverse
        } else {
          const rawSrc = _getExportSrc(node);
          if (rawSrc) starSources.push(rawSrc);
        }
      } else {
        processExportStatement(node, functions, exports);
      }
    }
  }
  if (lang === 'javascript') extractCJSExports(src, exports);
  return starSources;
}

// ─── Python ───────────────────────────────────────────────────────────────

function extractPython(rootNode, functions, exports) {
  let explicitAll = null; // null = no __all__, [] = empty

  for (let i = 0; i < rootNode.childCount; i++) {
    const node = rootNode.child(i);

    // Detect __all__ = ['foo', 'bar']
    if (node.type === 'expression_statement') {
      const inner = node.child(0);
      if (inner && (inner.type === 'assignment' || inner.type === 'augmented_assignment')) {
        const left = inner.childForFieldName('left');
        const right = inner.childForFieldName('right');
        if (left?.text === '__all__' && right?.type === 'list') {
          if (explicitAll === null) explicitAll = [];
          for (let j = 0; j < right.childCount; j++) {
            const item = right.child(j);
            if (item.type === 'string') {
              const name = item.text.replace(/^['"]+/, '').replace(/['"]+$/, '');
              if (name && !explicitAll.includes(name)) explicitAll.push(name);
            }
          }
        }
      }
    }

    if (node.type === 'function_definition') {
      const name = node.childForFieldName('name')?.text;
      if (name) functions.push({ name, params: node.childForFieldName('parameters')?.text || '()', returnType: '' });
    } else if (node.type === 'decorated_definition') {
      for (let j = 0; j < node.childCount; j++) {
        const child = node.child(j);
        if (child.type === 'function_definition') {
          const name = child.childForFieldName('name')?.text;
          if (name) functions.push({ name, params: child.childForFieldName('parameters')?.text || '()', returnType: '' });
        }
      }
    } else if (node.type === 'class_definition') {
      const body = node.childForFieldName('body');
      if (body) {
        for (let j = 0; j < body.childCount; j++) {
          const m = body.child(j);
          if (m.type === 'function_definition') {
            const name = m.childForFieldName('name')?.text;
            if (name && name !== '__init__') {
              functions.push({ name, params: m.childForFieldName('parameters')?.text || '()', returnType: '' });
            }
          }
        }
      }
    }
  }

  if (explicitAll !== null) {
    for (const name of explicitAll) {
      if (!exports.includes(name)) exports.push(name);
    }
  } else {
    for (const fn of functions) {
      if (!fn.name.startsWith('_') && !exports.includes(fn.name)) exports.push(fn.name);
    }
  }
}

// ─── Go ───────────────────────────────────────────────────────────────────

function extractGo(rootNode, functions, exports) {
  for (let i = 0; i < rootNode.childCount; i++) {
    const node = rootNode.child(i);

    if (node.type === 'function_declaration' || node.type === 'method_declaration') {
      const name = node.childForFieldName('name')?.text;
      if (name) {
        functions.push({ name, params: node.childForFieldName('parameters')?.text || '()', returnType: '' });
        if (/^[A-Z]/.test(name)) exports.push(name);
      }
    }

    // Interface type declarations: track method signatures as behavioral surface
    if (node.type === 'type_declaration') {
      for (let j = 0; j < node.childCount; j++) {
        const spec = node.child(j);
        if (spec.type !== 'type_spec') continue;
        const typeNode = spec.childForFieldName('type');
        if (!typeNode || typeNode.type !== 'interface_type') continue;
        const interfaceName = spec.childForFieldName('name')?.text;
        const isExported = interfaceName && /^[A-Z]/.test(interfaceName);
        for (let k = 0; k < typeNode.childCount; k++) {
          const method = typeNode.child(k);
          // tree-sitter-go uses method_elem (v0.21+) or method_spec
          if (method.type === 'method_elem' || method.type === 'method_spec') {
            const name = method.childForFieldName('name')?.text;
            if (name) {
              functions.push({ name, params: method.childForFieldName('parameters')?.text || '()', returnType: '' });
              if (isExported) exports.push(name);
            }
          }
        }
      }
    }
  }
}

// ─── Rust ─────────────────────────────────────────────────────────────────

function isPub(node) {
  for (let i = 0; i < node.childCount; i++) {
    if (node.child(i).type === 'visibility_modifier') return true;
  }
  return false;
}

function _extractFnItems(parentNode, functions, exports) {
  for (let i = 0; i < parentNode.childCount; i++) {
    const node = parentNode.child(i);
    if (node.type === 'function_item') {
      const name = node.childForFieldName('name')?.text;
      if (name) {
        functions.push({ name, params: node.childForFieldName('parameters')?.text || '()', returnType: '' });
        if (isPub(node)) exports.push(name);
      }
    }
  }
}

function extractRust(rootNode, functions, exports) {
  for (let i = 0; i < rootNode.childCount; i++) {
    const node = rootNode.child(i);

    if (node.type === 'function_item') {
      const name = node.childForFieldName('name')?.text;
      if (name) {
        functions.push({ name, params: node.childForFieldName('parameters')?.text || '()', returnType: '' });
        if (isPub(node)) exports.push(name);
      }
    } else if (node.type === 'impl_item') {
      for (let j = 0; j < node.childCount; j++) {
        if (node.child(j).type === 'declaration_list') {
          _extractFnItems(node.child(j), functions, exports);
        }
      }
    } else if (node.type === 'trait_item') {
      // Trait methods are part of the public contract when the trait is pub
      const traitIsPub = isPub(node);
      for (let j = 0; j < node.childCount; j++) {
        if (node.child(j).type !== 'declaration_list') continue;
        const list = node.child(j);
        for (let k = 0; k < list.childCount; k++) {
          const method = list.child(k);
          // function_signature_item = required method (no default body)
          // function_item = method with default implementation
          if (method.type === 'function_item' || method.type === 'function_signature_item') {
            const name = method.childForFieldName('name')?.text;
            if (name) {
              functions.push({ name, params: method.childForFieldName('parameters')?.text || '()', returnType: '' });
              if (traitIsPub) exports.push(name);
            }
          }
        }
      }
    }
  }
}

// ─── Entry point ──────────────────────────────────────────────────────────

async function extractSurface(filePath, _visited) {
  // _visited tracks files mid-resolution to break circular barrel chains
  const visited = _visited || new Set();
  if (visited.has(filePath)) return null;
  visited.add(filePath);

  let src;
  try { src = fs.readFileSync(filePath, 'utf8'); }
  catch (err) { dbg('read error', filePath, err.message); return null; }

  if (isRegexLang(filePath)) return extractDartSurface(src);

  let parser;
  try { parser = await getParser(filePath); }
  catch (err) { dbg('parser load', filePath, err.message); return null; }
  if (!parser) return null;

  const lang = getLang(filePath);
  let tree;
  try { tree = parser.parse(src); }
  catch (err) { dbg('parse error', filePath, err.message); return null; }

  const functions = [];
  const exports = [];
  let starSources = [];

  try {
    if (lang === 'javascript' || lang === 'typescript' || lang === 'tsx') {
      starSources = extractJSTS(tree.rootNode, src, lang, functions, exports);
    } else if (lang === 'python') {
      extractPython(tree.rootNode, functions, exports);
    } else if (lang === 'go') {
      extractGo(tree.rootNode, functions, exports);
    } else if (lang === 'rust') {
      extractRust(tree.rootNode, functions, exports);
    }
  } catch (err) {
    dbg('extraction error', filePath, err.message);
  }

  // Resolve export * from '...' barrel re-exports (recursive, circular-safe)
  for (const rawSrc of starSources) {
    const resolved = _resolveBarrel(rawSrc, filePath);
    if (!resolved) continue;
    const barrelSurface = await extractSurface(resolved, visited);
    if (barrelSurface) {
      for (const name of barrelSurface.exports) {
        if (!exports.includes(name)) exports.push(name);
      }
    }
  }

  return { functions, exports, lineCount: src.split('\n').length };
}

module.exports = { extractSurface };
