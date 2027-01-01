import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { shortCopy } from './short-copy.js';

RuleTester.describe = describe;
RuleTester.it = it;
const tester = new RuleTester({ languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } });
const long = [{ messageId: 'long' }];

tester.run('a text on screen has six written words at most', shortCopy, {
  valid: [
    { name: 'a word, a figure, an arrow', code: '<p>Last {n} serious games · {a} → {b}</p>' },
    { name: 'the longest branch counts, not their sum', code: "<p>{ok ? 'Play your next games' : 'Games not read. Reload the page.'}</p>" },
    { name: 'two short blocks in one box', code: '<div><p>Find a better move</p><p>Play your next games</p></div>' },
    { name: 'what only a screen reader says', code: '<p aria-label="Your winning chances all through the game, move by move">{x}</p>' },
    { name: 'the same, in an object', code: "const a11y = { 'aria-label': 'Your winning chances all through the game' };" },
    { name: 'a thrown error', code: "throw new Error('The reducer was called with an unknown action type');" },
    { name: 'a console line', code: "console.error('Failed to load the games of this player today');" },
    { name: 'classes are not words', code: "<p className={on ? 'flex grid block table hidden inline contents' : ''}>Won</p>" },
  ],
  invalid: [
    { name: 'a sentence', code: '<p>Play the move you prepared on the board.</p>', errors: long },
    { name: 'a sentence cut by bold and moves', code: '<p>You played <b>{move}</b>: your chances <i>went from</i> {a} to {b}.</p>', errors: long },
    { name: 'a sentence in a condition', code: "<p>{ok && 'Come back tomorrow, or after your next games.'}</p>", errors: long },
    { name: 'a sentence given to a component', code: '<Hero facts="You score below your average on this line." />', errors: long },
    { name: 'a message', code: 'show({ text: `${move} and what follows removed from your repertoire` })', errors: long },
    { name: 'a constant', code: "const text = 'Sign-in failed because the server is not answering now';", errors: long },
    { name: 'a lowercase constant', code: "const text = 'play the move you prepared on the board';", errors: long },
    { name: 'the text side of a mixed condition', code: '<p>{ok ? <b>x</b> : "play the move you prepared on the board"}</p>', errors: long },
    { name: 'a tooltip', code: '<b title="Engine evaluation after the move, from your side">{x}</b>', errors: long },
  ],
});
