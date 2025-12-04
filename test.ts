// Test file for PostScript Interpreter
import { PostScriptInterpreter } from './interpreter';

console.log('=== PostScript Interpreter Tests ===\n');

// Test 1: Basic arithmetic
console.log('Test 1: Basic Arithmetic');
const interp1 = new PostScriptInterpreter();
interp1.interpret('3 4 add 2 mul =');
console.log('Expected: 14\n');

// Test 2: Stack operations
console.log('Test 2: Stack Operations');
const interp2 = new PostScriptInterpreter();
interp2.interpret('1 2 3 exch = = =');
console.log('Expected: 2, 1, 3\n');

// Test 3: Dynamic scoping
console.log('Test 3: Dynamic Scoping (Default)');
const interp3 = new PostScriptInterpreter(false); // dynamic scoping
interp3.interpret(`
  /x 10 def
  /f { x } def
  /x 20 def
  f =
`);
console.log('Expected: 20 (dynamic scoping uses current x)\n');

// Test 4: Lexical scoping
console.log('Test 4: Lexical Scoping');
const interp4 = new PostScriptInterpreter(true); // lexical scoping
interp4.interpret(`
  /x 10 def
  /f { x } def
  /x 20 def
  f =
`);
console.log('Expected: 10 (lexical scoping uses x at definition time)\n');

// Test 5: String operations
console.log('Test 5: String Operations');
const interp5 = new PostScriptInterpreter();
interp5.interpret('(Hello) length =');
console.log('Expected: 5\n');

// Test 6: Flow control
console.log('Test 6: Flow Control');
const interp6 = new PostScriptInterpreter();
interp6.interpret('5 3 gt {(Greater) print} {(Less) print} ifelse');
console.log('\nExpected: Greater\n');

// Test 7: For loop
console.log('Test 7: For Loop');
const interp7 = new PostScriptInterpreter();
interp7.interpret('1 1 5 { = } for');
console.log('Expected: 1, 2, 3, 4, 5\n');

// Test 8: Dictionary operations
console.log('Test 8: Dictionary Operations');
const interp8 = new PostScriptInterpreter();
interp8.interpret('10 dict /mydict exch def mydict begin /answer 42 def end mydict /answer get =');
console.log('Expected: 42\n');

console.log('=== All Tests Complete ===');

