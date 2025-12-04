# PostScript Interpreter in TypeScript

A complete PostScript interpreter implementation supporting the full command subset from the assignment, with both dynamic and lexical scoping modes.

## Prerequisites

- **Node.js** (version 14 or higher recommended)
- **npm** (comes with Node.js)

## Installation

1. Navigate to the project directory:
   ```bash
   cd HW4
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

   This will install:
   - TypeScript (`typescript`)
   - ts-node (for running TypeScript files directly)
   - Node.js type definitions (`@types/node`)

## Running Tests

After installing dependencies, you can run the test suite:

```bash
npm test
```

Or directly with ts-node:
```bash
npx ts-node test.ts
```

The test suite includes:
- Basic arithmetic operations
- Stack manipulation
- Dynamic and lexical scoping examples
- String operations
- Flow control (if/ifelse)
- Loops (for, repeat)
- Dictionary operations

Expected output should show all tests passing with their expected results.

## Features

- **Complete Command Support**: All commands from the PostScript command subset document
  - Stack manipulation (exch, pop, copy, dup, clear, count)
  - Arithmetic operations (add, sub, mul, div, mod, abs, neg, ceiling, floor, round, sqrt)
  - Dictionary operations (dict, begin, end, def, length, maxlength)
  - String operations (length, get, getinterval, putinterval)
  - Boolean/Bit operations (eq, ne, gt, lt, ge, le, and, or, not, true, false)
  - Flow control (if, ifelse, for, repeat, quit)
  - I/O operations (print, =, ==)

- **Scoping Modes**:
  - **Dynamic Scoping** (default): Variables are resolved from the current dictionary stack
  - **Lexical Scoping**: Variables are resolved from the dictionary stack at procedure definition time

## Usage

### Basic Usage

```typescript
import { PostScriptInterpreter } from './interpreter';

// Create interpreter with dynamic scoping (default)
const interp = new PostScriptInterpreter();

// Or with lexical scoping
const interpLexical = new PostScriptInterpreter(true);

// Interpret PostScript code
interp.interpret('3 4 add =');  // Output: 7
```

### Dynamic vs Lexical Scoping Example

```typescript
// Dynamic Scoping (default)
const interpDynamic = new PostScriptInterpreter(false);
interpDynamic.interpret(`
  /x 10 def
  /f { x } def
  /x 20 def
  f =
`);
// Output: 20 (uses current x value)

// Lexical Scoping
const interpLexical = new PostScriptInterpreter(true);
interpLexical.interpret(`
  /x 10 def
  /f { x } def
  /x 20 def
  f =
`);
// Output: 10 (uses x value at definition time)
```

### Switching Scoping Mode

```typescript
const interp = new PostScriptInterpreter();
interp.setScopingMode('lexical');  // Switch to lexical scoping
interp.setScopingMode('dynamic');  // Switch back to dynamic scoping
```

## Examples

### Arithmetic
```typescript
interp.interpret('3 4 add 2 mul =');  // (3 + 4) * 2 = 14
```

### Stack Operations
```typescript
interp.interpret('1 2 3 exch = = =');  // Exchanges top two, outputs: 2, 1, 3
```

### Flow Control
```typescript
interp.interpret('5 3 gt {(Greater)} {(Less)} ifelse');  // Output: Greater
```

### Loops
```typescript
interp.interpret('1 1 5 { = } for');  // Output: 1, 2, 3, 4, 5
```

### Dictionaries
```typescript
interp.interpret(`
  10 dict /mydict exch def
  mydict begin
    /answer 42 def
  end
  mydict /answer get =
`);  // Output: 42
```

### String Operations
```typescript
interp.interpret('(Hello World) length =');  // Output: 11
interp.interpret('(Hello) 0 2 getinterval =');  // Output: He
```

## API

### Constructor
- `new PostScriptInterpreter(useLexicalScoping?: boolean)`: Creates a new interpreter

### Methods
- `interpret(input: string)`: Interprets PostScript code
- `setScopingMode(mode: 'dynamic' | 'lexical')`: Sets the scoping mode
- `getOutput(): string`: Returns accumulated output
- `clearOutput(): void`: Clears the output buffer
- `getStack(): PostScriptValue[]`: Returns current operand stack (for debugging)
- `getDictionaryStack(): PostScriptDictionary[]`: Returns current dictionary stack (for debugging)

## Implementation Notes

- Strings in JavaScript are immutable, so `putinterval` creates new strings and replaces references
- Procedures capture the dictionary stack at creation time when using lexical scoping
- The interpreter supports nested procedures and complex control flow
- Error handling includes stack underflow, type errors, and bounds checking

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Run tests:**
   ```bash
   npm test
   ```

3. **Try it yourself:**
   ```bash
   npx ts-node -e "import {PostScriptInterpreter} from './interpreter'; const i = new PostScriptInterpreter(); i.interpret('3 4 add =');"
   ```

## Compiling to JavaScript

If you want to compile TypeScript to JavaScript first:

```bash
npx tsc interpreter.ts test.ts
node test.js
```

Or use the build script:
```bash
npm run build
```

