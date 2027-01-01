// Les mots à l'écran (CLAUDE.md, « Words on screen ») : un picto, un mot, une flèche, pas une phrase.
// Compte les mots écrits en dur d'un même bloc de texte, balises internes comprises ; un « a ? b : c » compte sa
// branche la plus longue. Les valeurs calculées (un coup, un nombre) ne comptent pas.

// Lus par l'écran vocal ou par le code, jamais affichés.
const SILENT = /^(aria-.*|class(Name)?|style|d|key|id|role|to|href|src|type|viewBox|transform|transition|points|fill|stroke.*)$/;
// Écrits à l'écran depuis un composant ou un objet : facts="…", show({ text: '…' }), { label: '…' }.
const WRITTEN = /^(text|label|title|detail|facts|summary|message|description|tooltip|error|heading|headline|action|progress|name|placeholder)$/;
// Une chaîne dont presque tout est un mot ordinaire : ni des classes CSS, ni une requête, ni un chemin.
const PLAIN = /^[("“]?(\p{Lu}?\p{Ll}+([-'’.]\p{L}+)*|I|A|X|\d+)[.,:;!?…)"”]*$/u;
const isSentence = (text) => {
  const tokens = text.match(/[^\s·→←…/]+/g) ?? [];
  const hyphened = tokens.filter((token) => token.includes('-')).length;
  return tokens.filter((token) => PLAIN.test(token)).length >= tokens.length * 0.8 && hyphened <= tokens.length / 4;
};

const words = (text) => (text.match(/[^\s·→←…/]+/g) ?? []).filter((token) => /\p{L}/u.test(token)).length;
const longest = (counts) => Math.max(0, ...counts);
const sum = (counts) => counts.reduce((total, count) => total + count, 0);

function isSilentElement(node) {
  return node.openingElement.attributes.some(
    (attribute) => attribute.name?.name === 'className' && attribute.value?.type === 'Literal' && /(^|\s)sr-only(\s|$)/.test(attribute.value.value),
  );
}

/** Les mots que `node` écrit, au plus. */
function count(node) {
  switch (node?.type) {
    case 'JSXText':
      return words(node.value);
    case 'Literal':
      return typeof node.value === 'string' ? words(node.value) : 0;
    case 'TemplateLiteral':
      return sum(node.quasis.map((part) => words(part.value.cooked))) + sum(node.expressions.map(count));
    case 'JSXExpressionContainer':
      return count(node.expression);
    case 'ConditionalExpression':
      return longest([count(node.consequent), count(node.alternate)]);
    case 'LogicalExpression':
      return node.operator === '&&' ? count(node.right) : longest([count(node.left), count(node.right)]);
    case 'TSAsExpression':
      return count(node.expression);
    case 'BinaryExpression':
      return node.operator === '+' ? count(node.left) + count(node.right) : 0;
    case 'JSXFragment':
      return sum(node.children.map(count));
    case 'JSXElement':
      return isSilentElement(node) ? 0 : sum(node.children.map(count));
    default:
      return 0;
  }
}

/** Ce qui écrit du texte tout seul, pas une boîte qui contient d'autres blocs. */
const writes = (node) =>
  node.type === 'JSXText'
    ? words(node.value) > 0
    : node.type === 'JSXExpressionContainer' && !['JSXElement', 'JSXFragment'].includes(node.expression.type) && count(node.expression) > 0 && !holdsElement(node.expression);

const holdsElement = (node) =>
  node.type === 'ConditionalExpression'
    ? holdsElement(node.consequent) || holdsElement(node.alternate)
    : node.type === 'LogicalExpression'
      ? holdsElement(node.right)
      : node.type === 'JSXElement' || node.type === 'JSXFragment';

export const shortCopy = {
  meta: {
    type: 'suggestion',
    schema: [{ type: 'object', properties: { max: { type: 'integer' } }, additionalProperties: false }],
    messages: {
      long: '{{count}} words on screen, {{max}} at most: a picto, a word, an arrow (CLAUDE.md, "Words on screen").',
    },
  },
  create(context) {
    const max = context.options[0]?.max ?? 6;
    // Un bloc trop long se signale une fois, à son élément le plus haut.
    const reported = new Set();
    const check = (node) => {
      for (let parent = node; parent; parent = parent.parent) if (reported.has(parent)) return;
      const total = count(node);
      if (total <= max) return;
      reported.add(node);
      context.report({ node, messageId: 'long', data: { count: total, max } });
    };
    // Un attribut muet, un type, une erreur levée ou une ligne de console : rien de cela n'arrive à l'écran.
    const isUnseen = (node) => {
      for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent) {
        if (parent.type === 'TSLiteralType' || parent.type === 'ThrowStatement') return true;
        if (parent.type === 'CallExpression' && parent.callee.object?.name === 'console') return true;
        if (parent.type === 'Property' && child === parent.value && SILENT.test(parent.key.name ?? parent.key.value ?? '')) return true;
        if (parent.type === 'JSXAttribute') return SILENT.test(parent.name.name);
        if (parent.type === 'JSXElement' || parent.type === 'ImportDeclaration') return false;
      }
      return false;
    };
    /** Une chaîne hors du JSX (un message, une constante) : seule une phrase compte. */
    const loose = (node, text) => {
      if (isUnseen(node) || !isSentence(text)) return;
      check(node);
    };
    return {
      JSXElement(node) {
        if (!isSilentElement(node) && node.children.some(writes)) check(node);
      },
      JSXFragment(node) {
        if (node.children.some(writes)) check(node);
      },
      JSXAttribute(node) {
        if (WRITTEN.test(node.name.name) && node.value) check(node.value);
      },
      Property(node) {
        if (WRITTEN.test(node.key.name ?? '') && !isUnseen(node.value)) check(node.value);
      },
      Literal(node) {
        if (typeof node.value === 'string') loose(node, node.value);
      },
      TemplateLiteral(node) {
        loose(node, node.quasis.map((part) => part.value.cooked).join('X'));
      },
    };
  },
};
