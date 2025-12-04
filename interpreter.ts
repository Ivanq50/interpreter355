import { stdout } from 'process';
// PostScript Interpreter in TypeScript
// Supports dynamic scoping by default with option for lexical scoping

type PostScriptValue = 
    | number 
    | string 
    | boolean 
    | PostScriptArray 
    | PostScriptDictionary 
    | PostScriptProcedure
    | { __nameLiteral: true; value: string };

interface PostScriptArray extends Array<PostScriptValue> {
    // Array type for PostScript sequences
}

interface PostScriptDictionary {
    [key: string]: PostScriptValue;
    __maxlength: number;
}

interface PostScriptProcedure {
    type: 'procedure';
    body: PostScriptValue[];
    lexicalScope?: PostScriptDictionary[]; // For lexical scoping - captures dict stack at creation
}

class PostScriptInterpreter {
    private operandStack: PostScriptValue[] = [];
    private dictionaryStack: PostScriptDictionary[] = [];
    private scopingMode: 'dynamic' | 'lexical' = 'dynamic';
    private shouldQuit: boolean = false;
    private output: string = '';

    constructor(useLexicalScoping: boolean = false) {
        this.scopingMode = useLexicalScoping ? 'lexical' : 'dynamic';
        // Initialize with system dictionary
        this.dictionaryStack.push({ __maxlength: 0 });
    }

    // Set scoping mode
    setScopingMode(mode: 'dynamic' | 'lexical'): void {
        this.scopingMode = mode;
    }

    // Get output
    getOutput(): string {
        return this.output;
    }

    // Clear output
    clearOutput(): void {
        this.output = '';
    }

    // Tokenize input
    tokenize(input: string): string[] {
        const tokens: string[] = [];
        let current = '';
        let inString = false;
        let stringDelim = '';
        let parenDepth = 0;
        let braceDepth = 0;

        for (let i = 0; i < input.length; i++) {
            const char = input[i];
            const nextChar = input[i + 1];

            if (char === '\\' && inString) {
                current += char;
                if (i + 1 < input.length) {
                    current += input[++i];
                }
                continue;
            }

            // If we're inside a procedure (braceDepth > 0), handle braces for nesting
            if (braceDepth > 0) {
                if (char === '{') {
                    braceDepth++;
                    current += char;
                    continue;
                }
                if (char === '}') {
                    current += char;
                    braceDepth--;
                    if (braceDepth === 0) {
                        // Outermost brace closed, push the procedure token
                        tokens.push(current);
                        current = '';
                    }
                    continue;
                }
                // Otherwise, just accumulate
                current += char;
                continue;
            }

            // Check for opening brace (when not inside a brace)
            if (char === '{' && !inString) {
                if (current.trim()) {
                    tokens.push(current.trim());
                    current = '';
                }
                braceDepth = 1;
                current = char;
                continue;
            }

            if (char === '(' && !inString) {
                if (current.trim()) {
                    tokens.push(current.trim());
                    current = '';
                }
                parenDepth = 1;
                inString = true;
                stringDelim = '(';
                current = char;
                continue;
            }

            if (inString && char === '(') {
                parenDepth++;
                current += char;
                continue;
            }

            if (inString && char === ')') {
                parenDepth--;
                current += char;
                if (parenDepth === 0) {
                    // String is complete
                    tokens.push(current);
                    current = '';
                    inString = false;
                }
                continue;
            }



            if (inString) {
                current += char;
                continue;
            }

            if (/\s/.test(char)) {
                if (current.trim()) {
                    tokens.push(current.trim());
                    current = '';
                }
            } else {
                current += char;
            }
        }

        if (current.trim()) {
            tokens.push(current.trim());
        }

        return tokens.filter(t => t.length > 0);
    }

    // Parse a token into a PostScript value
    parseToken(token: string): PostScriptValue {
        // String literal
        if (token.startsWith('(') && token.endsWith(')')) {
            return token.slice(1, -1);
        }

        // Procedure (array)
        if (token.startsWith('{') && token.endsWith('}')) {
            const body = token.slice(1, -1).trim();
            if (body.length === 0) {
                const proc: PostScriptProcedure = { type: 'procedure', body: [] };
                if (this.scopingMode === 'lexical') {
                    // Capture the entire dictionary stack at procedure creation time
                    // Make deep copies so changes don't affect the captured scope
                    proc.lexicalScope = this.dictionaryStack.map(dict => {
                        const copy: PostScriptDictionary = { __maxlength: dict.__maxlength };
                        for (const key in dict) {
                            if (key !== '__maxlength') {
                                copy[key] = this.deepCopy(dict[key]);
                            }
                        }
                        return copy;
                    });
                }
                return proc;
            }
            const tokens = this.tokenize(body);
            const procedureBody: PostScriptValue[] = [];
            for (const t of tokens) {
                procedureBody.push(this.parseToken(t));
            }
            const proc: PostScriptProcedure = { type: 'procedure', body: procedureBody };
            if (this.scopingMode === 'lexical') {
                // Capture the entire dictionary stack at procedure creation time for lexical scoping
                // Make deep copies so changes don't affect the captured scope
                proc.lexicalScope = this.dictionaryStack.map(dict => {
                    const copy: PostScriptDictionary = { __maxlength: dict.__maxlength };
                    for (const key in dict) {
                        if (key !== '__maxlength') {
                            copy[key] = this.deepCopy(dict[key]);
                        }
                    }
                    return copy;
                });
            }
            return proc;
        }

        // Number
        const num = parseFloat(token);
        if (!isNaN(num) && isFinite(num)) {
            return num;
        }

        // Boolean literals
        if (token === 'true') return true;
        if (token === 'false') return false;

        // Name literal (starts with /)
        // We need to mark it as a literal so it's not looked up
        if (token.startsWith('/')) {
            return { __nameLiteral: true, value: token.substring(1) };
        }

        // Return as string if nothing else matches
        return token;
    }

    // Look up a name in dictionaries (respecting scoping)
    lookup(name: string, lexicalScope?: PostScriptDictionary[]): PostScriptValue | null {
        if (this.scopingMode === 'dynamic') {
            // Dynamic scoping: search from top of dictionary stack
            for (let i = this.dictionaryStack.length - 1; i >= 0; i--) {
                if (name in this.dictionaryStack[i]) {
                    return this.dictionaryStack[i][name];
                }
            }
        } else {
            // Lexical scoping: search in lexical scope first (if provided), then current dict stack
            if (lexicalScope) {
                // Search in lexical scope (from procedure's captured environment)
                for (let i = lexicalScope.length - 1; i >= 0; i--) {
                    if (name in lexicalScope[i]) {
                        return lexicalScope[i][name];
                    }
                }
            }
            // Fall back to current dictionary stack for built-ins
            for (let i = this.dictionaryStack.length - 1; i >= 0; i--) {
                if (name in this.dictionaryStack[i]) {
                    return this.dictionaryStack[i][name];
                }
            }
        }
        return null;
    }

    // Get current dictionary (top of stack)
    getCurrentDictionary(): PostScriptDictionary {
        return this.dictionaryStack[this.dictionaryStack.length - 1];
    }

    // Execute a procedure
    executeProcedure(proc: PostScriptProcedure): void {
        const savedDictStack = [...this.dictionaryStack];
        const savedScopingMode = this.scopingMode;
        
        // For lexical scoping, we need to pass the lexical scope to execute
        // We'll handle this by temporarily storing it in a context
        const originalExecute = this.execute.bind(this);
        
        // Create a closure that uses lexical scope if available
        if (this.scopingMode === 'lexical' && proc.lexicalScope) {
            // Store lexical scope for use during execution
            (this as any).__currentLexicalScope = proc.lexicalScope;
        } else {
            (this as any).__currentLexicalScope = undefined;
        }

        for (const value of proc.body) {
            if (this.shouldQuit) break;
            this.execute(value);
        }

        // Clean up
        (this as any).__currentLexicalScope = undefined;
        this.dictionaryStack = savedDictStack;
        this.scopingMode = savedScopingMode;
    }

    // Execute a value (push literal or execute command)
    execute(value: PostScriptValue): void {
        if (this.shouldQuit) return;

        // Check if it's a name literal (from /name syntax)
        if (typeof value === 'object' && value !== null && '__nameLiteral' in value) {
            this.operandStack.push((value as any).value);
            return;
        }

        if (typeof value === 'string' && !value.startsWith('(')) {
            // Might be a name - try to look it up
            const lexicalScope = (this as any).__currentLexicalScope;
            const lookedUp = this.lookup(value, lexicalScope);
            if (lookedUp !== null) {
                if (typeof lookedUp === 'object' && lookedUp !== null && 'type' in lookedUp && lookedUp.type === 'procedure') {
                    this.executeProcedure(lookedUp as PostScriptProcedure);
                } else {
                    this.operandStack.push(lookedUp);
                }
                return;
            }
            // Not found in dictionary - could be a command or a name literal
            // Try executing as command first, if it fails, it will be handled
            // But actually, if it's not found, it might be a name literal we want to push
            // Let's check if it's a known command first
            if (this.isCommand(value)) {
                this.executeCommand(value);
                return;
            }
            // Not a command and not in dictionary - push as name literal
            this.operandStack.push(value);
            return;
        }

        // Push literal value
        if (typeof value === 'number' || 
            typeof value === 'boolean' || 
            (typeof value === 'string' && value.startsWith('(')) ||
            (typeof value === 'object' && 'type' in value && value.type === 'procedure') ||
            Array.isArray(value) ||
            (typeof value === 'object' && !('type' in value))) {
            this.operandStack.push(value);
            return;
        }

        // If it's a string that's not a literal, it might be a command
        if (typeof value === 'string') {
            this.executeCommand(value);
        }
    }

    // Check if a string is a known command
    isCommand(cmd: string): boolean {
        const commands = [
            'exch', 'pop', 'copy', 'dup', 'clear', 'count',
            'add', 'sub', 'mul', 'div', 'idiv', 'mod', 'abs', 'neg', 'ceiling', 'floor', 'round', 'sqrt',
            'dict', 'begin', 'end', 'def', 'length', 'maxlength',
            'get', 'getinterval', 'putinterval',
            'eq', 'ne', 'ge', 'gt', 'le', 'lt', 'and', 'or', 'not', 'true', 'false',
            'if', 'ifelse', 'for', 'repeat', 'quit',
            'print', '=', '=='
        ];
        return commands.includes(cmd);
    }

    // Execute a command
    executeCommand(cmd: string): void {
        switch (cmd) {
            // Stack manipulation
            case 'exch': this.cmdExch(); break;
            case 'pop': this.cmdPop(); break;
            case 'copy': this.cmdCopy(); break;
            case 'dup': this.cmdDup(); break;
            case 'clear': this.cmdClear(); break;
            case 'count': this.cmdCount(); break;

            // Arithmetic
            case 'add': this.cmdAdd(); break;
            case 'sub': this.cmdSub(); break;
            case 'mul': this.cmdMul(); break;
            case 'div': this.cmdDiv(); break;
            case 'idiv': this.cmdIdiv(); break;
            case 'mod': this.cmdMod(); break;
            case 'abs': this.cmdAbs(); break;
            case 'neg': this.cmdNeg(); break;
            case 'ceiling': this.cmdCeiling(); break;
            case 'floor': this.cmdFloor(); break;
            case 'round': this.cmdRound(); break;
            case 'sqrt': this.cmdSqrt(); break;

            // Dictionary
            case 'dict': this.cmdDict(); break;
            case 'begin': this.cmdBegin(); break;
            case 'end': this.cmdEnd(); break;
            case 'def': this.cmdDef(); break;

            // String operations (also length for dict)
            case 'length': this.cmdLength(); break;
            case 'get': this.cmdGet(); break;
            case 'getinterval': this.cmdGetinterval(); break;
            case 'putinterval': this.cmdPutinterval(); break;
            case 'maxlength': this.cmdMaxlength(); break;

            // Boolean/Bit operations
            case 'eq': this.cmdEq(); break;
            case 'ne': this.cmdNe(); break;
            case 'ge': this.cmdGe(); break;
            case 'gt': this.cmdGt(); break;
            case 'le': this.cmdLe(); break;
            case 'lt': this.cmdLt(); break;
            case 'and': this.cmdAnd(); break;
            case 'or': this.cmdOr(); break;
            case 'not': this.cmdNot(); break;
            case 'true': this.operandStack.push(true); break;
            case 'false': this.operandStack.push(false); break;

            // Flow control
            case 'if': this.cmdIf(); break;
            case 'ifelse': this.cmdIfelse(); break;
            case 'for': this.cmdFor(); break;
            case 'repeat': this.cmdRepeat(); break;
            case 'quit': this.cmdQuit(); break;

            // I/O
            case 'print': this.cmdPrint(); break;
            case '=': this.cmdEquals(); break;
            case '==': this.cmdEqualsEquals(); break;

            default:
                // Unknown command - might be a name, push it
                this.operandStack.push(cmd);
        }
    }

    // Stack manipulation commands
    cmdExch(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: exch');
        const a = this.operandStack.pop()!;
        const b = this.operandStack.pop()!;
        this.operandStack.push(a);
        this.operandStack.push(b);
    }

    cmdPop(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: pop');
        this.operandStack.pop();
    }

    cmdCopy(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: copy');
        const n = this.operandStack.pop()!;
        if (typeof n !== 'number') throw new Error('Type error: copy expects number');
        if (this.operandStack.length < n) throw new Error('Stack underflow: copy');
        
        const items = this.operandStack.slice(-n);
        this.operandStack.push(...items);
    }

    cmdDup(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: dup');
        const top = this.operandStack[this.operandStack.length - 1];
        this.operandStack.push(this.deepCopy(top));
    }

    cmdClear(): void {
        this.operandStack = [];
    }

    cmdCount(): void {
        this.operandStack.push(this.operandStack.length);
    }

    // Arithmetic commands
    cmdAdd(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: add');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number' || typeof b !== 'number') {
            throw new Error('Type error: add expects numbers');
        }
        this.operandStack.push(a + b);
    }

    cmdSub(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: sub');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number' || typeof b !== 'number') {
            throw new Error('Type error: sub expects numbers');
        }
        this.operandStack.push(a - b);
    }

    cmdMul(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: mul');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number' || typeof b !== 'number') {
            throw new Error('Type error: mul expects numbers');
        }
        this.operandStack.push(a * b);
    }

    cmdDiv(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: div');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number' || typeof b !== 'number') {
            throw new Error('Type error: div expects numbers');
        }
        if (b === 0) throw new Error('Division by zero');
        this.operandStack.push(a / b);
    }

    cmdIdiv(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: idiv');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number' || typeof b !== 'number') {
            throw new Error('Type error: idiv expects integers');
        }
        if (b === 0) throw new Error('Division by zero');
        this.operandStack.push(Math.floor(a / b));
    }

    cmdMod(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: mod');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number' || typeof b !== 'number') {
            throw new Error('Type error: mod expects integers');
        }
        if (b === 0) throw new Error('Modulo by zero');
        this.operandStack.push(a % b);
    }

    cmdAbs(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: abs');
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number') throw new Error('Type error: abs expects number');
        this.operandStack.push(Math.abs(a));
    }

    cmdNeg(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: neg');
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number') throw new Error('Type error: neg expects number');
        this.operandStack.push(-a);
    }

    cmdCeiling(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: ceiling');
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number') throw new Error('Type error: ceiling expects number');
        this.operandStack.push(Math.ceil(a));
    }

    cmdFloor(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: floor');
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number') throw new Error('Type error: floor expects number');
        this.operandStack.push(Math.floor(a));
    }

    cmdRound(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: round');
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number') throw new Error('Type error: round expects number');
        this.operandStack.push(Math.round(a));
    }

    cmdSqrt(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: sqrt');
        const a = this.operandStack.pop()!;
        if (typeof a !== 'number') throw new Error('Type error: sqrt expects number');
        if (a < 0) throw new Error('Square root of negative number');
        this.operandStack.push(Math.sqrt(a));
    }

    // Dictionary commands
    cmdDict(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: dict');
        const capacity = this.operandStack.pop()!;
        if (typeof capacity !== 'number') throw new Error('Type error: dict expects number');
        const dict: PostScriptDictionary = { __maxlength: capacity };
        this.operandStack.push(dict);
    }

    cmdBegin(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: begin');
        const dict = this.operandStack.pop()!;
        if (typeof dict !== 'object' || !dict || Array.isArray(dict) || ('type' in dict)) {
            throw new Error('Type error: begin expects dictionary');
        }
        this.dictionaryStack.push(dict as PostScriptDictionary);
    }

    cmdEnd(): void {
        if (this.dictionaryStack.length <= 1) throw new Error('Dictionary stack underflow: end');
        this.dictionaryStack.pop();
    }

    cmdDef(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: def');
        // In PostScript: key value def
        // Stack has value on top, key below
        const value = this.operandStack.pop()!;
        const key = this.operandStack.pop()!;
        if (typeof key !== 'string') {
            throw new Error(`Type error: def expects string key, got ${typeof key}: ${key}`);
        }
        this.getCurrentDictionary()[key] = value;
    }

    cmdLength(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: length');
        const obj = this.operandStack.pop()!;
        if (typeof obj === 'string') {
            this.operandStack.push(obj.length);
        } else if (typeof obj === 'object' && !Array.isArray(obj) && !('type' in obj)) {
            // Dictionary
            const dict = obj as PostScriptDictionary;
            const keys = Object.keys(dict).filter(k => k !== '__maxlength');
            this.operandStack.push(keys.length);
        } else if (Array.isArray(obj)) {
            this.operandStack.push(obj.length);
        } else {
            throw new Error('Type error: length expects string, array, or dictionary');
        }
    }

    cmdMaxlength(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: maxlength');
        const dict = this.operandStack.pop()!;
        if (typeof dict !== 'object' || !dict || Array.isArray(dict) || ('type' in dict)) {
            throw new Error('Type error: maxlength expects dictionary');
        }
        const maxlen = (dict as PostScriptDictionary).__maxlength || 0;
        this.operandStack.push(maxlen);
    }

    // String commands
    cmdGet(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: get');
        const key = this.operandStack.pop()!;
        const obj = this.operandStack.pop()!;
        
        // Handle dictionary get
        if (typeof obj === 'object' && obj !== null && !Array.isArray(obj) && !('type' in obj)) {
            const dict = obj as PostScriptDictionary;
            if (typeof key !== 'string') throw new Error('Type error: dictionary get expects string key');
            if (key in dict && key !== '__maxlength') {
                this.operandStack.push(dict[key]);
            } else {
                throw new Error(`Key not found in dictionary: ${key}`);
            }
            return;
        }
        
        // Handle string/array get
        if (typeof key !== 'number') throw new Error('Type error: get expects number index for strings/arrays');
        if (typeof obj === 'string') {
            if (key < 0 || key >= obj.length) throw new Error('Index out of bounds: get');
            this.operandStack.push(obj.charCodeAt(key));
        } else if (Array.isArray(obj)) {
            if (key < 0 || key >= obj.length) throw new Error('Index out of bounds: get');
            this.operandStack.push(obj[key]);
        } else {
            throw new Error('Type error: get expects string, array, or dictionary');
        }
    }

    cmdGetinterval(): void {
        if (this.operandStack.length < 3) throw new Error('Stack underflow: getinterval');
        const count = this.operandStack.pop()!;
        const index = this.operandStack.pop()!;
        const str = this.operandStack.pop()!;
        if (typeof count !== 'number' || typeof index !== 'number') {
            throw new Error('Type error: getinterval expects numbers');
        }
        if (typeof str !== 'string') throw new Error('Type error: getinterval expects string');
        if (index < 0 || index + count > str.length) throw new Error('Index out of bounds: getinterval');
        this.operandStack.push(str.substring(index, index + count));
    }

    cmdPutinterval(): void {
        if (this.operandStack.length < 3) throw new Error('Stack underflow: putinterval');
        const str2 = this.operandStack.pop()!;
        const index = this.operandStack.pop()!;
        const str1 = this.operandStack.pop()!;
        if (typeof index !== 'number') throw new Error('Type error: putinterval expects number index');
        if (typeof str1 !== 'string' || typeof str2 !== 'string') {
            throw new Error('Type error: putinterval expects strings');
        }
        if (index < 0 || index + str2.length > str1.length) {
            throw new Error('Index out of bounds: putinterval');
        }
        // Strings are immutable in JS, so we create a new string
        // In PostScript, this modifies the string in place, but we'll replace references
        const result = str1.substring(0, index) + str2 + str1.substring(index + str2.length);
        // Replace all references to str1 in the operand stack
        for (let i = 0; i < this.operandStack.length; i++) {
            if (this.operandStack[i] === str1) {
                this.operandStack[i] = result;
            }
        }
        // Also check dictionary stack
        for (const dict of this.dictionaryStack) {
            for (const key in dict) {
                if (dict[key] === str1) {
                    dict[key] = result;
                }
            }
        }
        // putinterval doesn't push anything - it modifies in place
    }

    // Boolean/Bit operations
    cmdEq(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: eq');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        this.operandStack.push(this.valuesEqual(a, b));
    }

    cmdNe(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: ne');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        this.operandStack.push(!this.valuesEqual(a, b));
    }

    cmdGe(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: ge');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a === 'number' && typeof b === 'number') {
            this.operandStack.push(a >= b);
        } else if (typeof a === 'string' && typeof b === 'string') {
            this.operandStack.push(a >= b);
        } else {
            throw new Error('Type error: ge expects numbers or strings');
        }
    }

    cmdGt(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: gt');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a === 'number' && typeof b === 'number') {
            this.operandStack.push(a > b);
        } else if (typeof a === 'string' && typeof b === 'string') {
            this.operandStack.push(a > b);
        } else {
            throw new Error('Type error: gt expects numbers or strings');
        }
    }

    cmdLe(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: le');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a === 'number' && typeof b === 'number') {
            this.operandStack.push(a <= b);
        } else if (typeof a === 'string' && typeof b === 'string') {
            this.operandStack.push(a <= b);
        } else {
            throw new Error('Type error: le expects numbers or strings');
        }
    }

    cmdLt(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: lt');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a === 'number' && typeof b === 'number') {
            this.operandStack.push(a < b);
        } else if (typeof a === 'string' && typeof b === 'string') {
            this.operandStack.push(a < b);
        } else {
            throw new Error('Type error: lt expects numbers or strings');
        }
    }

    cmdAnd(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: and');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a === 'boolean' && typeof b === 'boolean') {
            this.operandStack.push(a && b);
        } else if (typeof a === 'number' && typeof b === 'number') {
            this.operandStack.push(a & b);
        } else {
            throw new Error('Type error: and expects booleans or integers');
        }
    }

    cmdOr(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: or');
        const b = this.operandStack.pop()!;
        const a = this.operandStack.pop()!;
        if (typeof a === 'boolean' && typeof b === 'boolean') {
            this.operandStack.push(a || b);
        } else if (typeof a === 'number' && typeof b === 'number') {
            this.operandStack.push(a | b);
        } else {
            throw new Error('Type error: or expects booleans or integers');
        }
    }

    cmdNot(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: not');
        const a = this.operandStack.pop()!;
        if (typeof a === 'boolean') {
            this.operandStack.push(!a);
        } else if (typeof a === 'number') {
            this.operandStack.push(~a);
        } else {
            throw new Error('Type error: not expects boolean or integer');
        }
    }

    // Flow control
    cmdIf(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: if');
        const proc = this.operandStack.pop()!;
        const condition = this.operandStack.pop()!;
        if (typeof condition !== 'boolean') throw new Error('Type error: if expects boolean');
        if (typeof proc !== 'object' || proc === null || !('type' in proc) || proc.type !== 'procedure') {
            throw new Error('Type error: if expects procedure');
        }
        if (condition) {
            this.executeProcedure(proc as PostScriptProcedure);
        }
    }

    cmdIfelse(): void {
        if (this.operandStack.length < 3) throw new Error('Stack underflow: ifelse');
        const proc2 = this.operandStack.pop()!;
        const proc1 = this.operandStack.pop()!;
        const condition = this.operandStack.pop()!;
        if (typeof condition !== 'boolean') throw new Error('Type error: ifelse expects boolean');
        if (typeof proc1 !== 'object' || proc1 === null || !('type' in proc1) || proc1.type !== 'procedure' ||
            typeof proc2 !== 'object' || proc2 === null || !('type' in proc2) || proc2.type !== 'procedure') {
            throw new Error('Type error: ifelse expects procedures');
        }
        if (condition) {
            this.executeProcedure(proc1 as PostScriptProcedure);
        } else {
            this.executeProcedure(proc2 as PostScriptProcedure);
        }
    }

    cmdFor(): void {
        if (this.operandStack.length < 4) throw new Error('Stack underflow: for');
        const proc = this.operandStack.pop()!;
        const limit = this.operandStack.pop()!;
        const increment = this.operandStack.pop()!;
        const initial = this.operandStack.pop()!;
        if (typeof initial !== 'number' || typeof increment !== 'number' || typeof limit !== 'number') {
            throw new Error('Type error: for expects numbers');
        }
        if (typeof proc !== 'object' || proc === null || !('type' in proc) || proc.type !== 'procedure') {
            throw new Error('Type error: for expects procedure');
        }

        const step = increment > 0 ? 1 : -1;
        for (let i = initial; (increment > 0 ? i <= limit : i >= limit); i += increment) {
            if (this.shouldQuit) break;
            this.operandStack.push(i);
            this.executeProcedure(proc as PostScriptProcedure);
        }
    }

    cmdRepeat(): void {
        if (this.operandStack.length < 2) throw new Error('Stack underflow: repeat');
        const proc = this.operandStack.pop()!;
        const count = this.operandStack.pop()!;
        if (typeof count !== 'number') throw new Error('Type error: repeat expects number');
        if (typeof proc !== 'object' || proc === null || !('type' in proc) || proc.type !== 'procedure') {
            throw new Error('Type error: repeat expects procedure');
        }
        for (let i = 0; i < count; i++) {
            if (this.shouldQuit) break;
            this.executeProcedure(proc as PostScriptProcedure);
        }
    }

    cmdQuit(): void {
        this.shouldQuit = true;
    }

    // I/O operations
        cmdPrint(): void {
            if (this.operandStack.length < 1) throw new Error('Stack underflow: print');
            const str = this.operandStack.pop()!;
            if (typeof str !== 'string') throw new Error('Type error: print expects string');
            this.output += str;
            stdout.write(str);
        }

        cmdEquals(): void {
            if (this.operandStack.length < 1) throw new Error('Stack underflow: =');
            const value = this.operandStack.pop()!;
            const repr = this.valueToString(value);
            this.output += repr + '\n';
            console.log(repr);
        }

    cmdEqualsEquals(): void {
        if (this.operandStack.length < 1) throw new Error('Stack underflow: ==');
        const value = this.operandStack.pop()!;
        const repr = this.valueToPostScriptString(value);
        this.output += repr + '\n';
        console.log(repr);
    }

    // Helper methods
    valuesEqual(a: PostScriptValue, b: PostScriptValue): boolean {
        if (typeof a !== typeof b) return false;
        if (typeof a === 'number' || typeof a === 'boolean' || typeof a === 'string') {
            return a === b;
        }
        if (Array.isArray(a) && Array.isArray(b)) {
            if (a.length !== b.length) return false;
            for (let i = 0; i < a.length; i++) {
                if (!this.valuesEqual(a[i], b[i])) return false;
            }
            return true;
        }
        if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
            if ('type' in a && 'type' in b && a.type === 'procedure' && b.type === 'procedure') {
                // Compare procedure bodies
                const procA = a as PostScriptProcedure;
                const procB = b as PostScriptProcedure;
                if (procA.body.length !== procB.body.length) return false;
                for (let i = 0; i < procA.body.length; i++) {
                    if (!this.valuesEqual(procA.body[i], procB.body[i])) return false;
                }
                return true;
            }
            // Dictionary comparison
            const keysA = Object.keys(a).filter(k => k !== '__maxlength');
            const keysB = Object.keys(b).filter(k => k !== '__maxlength');
            if (keysA.length !== keysB.length) return false;
            for (const key of keysA) {
                if (!(key in (b as PostScriptDictionary))) return false;
                if (!this.valuesEqual((a as PostScriptDictionary)[key], (b as PostScriptDictionary)[key])) return false;
            }
            return true;
        }
        return false;
    }

    valueToString(value: PostScriptValue): string {
        if (typeof value === 'number') return value.toString();
        if (typeof value === 'boolean') return value.toString();
        if (typeof value === 'string') return value;
        if (Array.isArray(value)) {
            return '[' + value.map(v => this.valueToString(v)).join(' ') + ']';
        }
        if (typeof value === 'object' && value !== null) {
            if ('type' in value && value.type === 'procedure') {
                return '{procedure}';
            }
            // Dictionary
            const dict = value as PostScriptDictionary;
            const entries = Object.keys(dict)
                .filter(k => k !== '__maxlength')
                .map(k => `${k}: ${this.valueToString(dict[k])}`);
            return `<<${entries.join(' ')}>>`;
        }
        return String(value);
    }

    valueToPostScriptString(value: PostScriptValue): string {
        if (typeof value === 'number') return value.toString();
        if (typeof value === 'boolean') return value.toString();
        if (typeof value === 'string') return `(${value})`;
        if (Array.isArray(value)) {
            return '[' + value.map(v => this.valueToPostScriptString(v)).join(' ') + ']';
        }
        if (typeof value === 'object' && value !== null) {
            if ('type' in value && value.type === 'procedure') {
                const proc = value as PostScriptProcedure;
                const bodyStr = proc.body.map(v => this.valueToPostScriptString(v)).join(' ');
                return `{${bodyStr}}`;
            }
            // Dictionary
            const dict = value as PostScriptDictionary;
            const entries = Object.keys(dict)
                .filter(k => k !== '__maxlength')
                .map(k => `/${k} ${this.valueToPostScriptString(dict[k])}`);
            return `<<${entries.join(' ')}>>`;
        }
        return String(value);
    }

    deepCopy(value: PostScriptValue): PostScriptValue {
        if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
            return value;
        }
        if (Array.isArray(value)) {
            return value.map(v => this.deepCopy(v));
        }
        if (typeof value === 'object' && value !== null) {
            if ('type' in value && value.type === 'procedure') {
                const proc = value as PostScriptProcedure;
                return {
                    type: 'procedure',
                    body: proc.body.map(v => this.deepCopy(v)),
                    lexicalScope: proc.lexicalScope ? proc.lexicalScope.map(d => ({ ...d })) : undefined
                };
            }
            // Dictionary
            const dict = value as PostScriptDictionary;
            const copy: PostScriptDictionary = { __maxlength: dict.__maxlength };
            for (const key in dict) {
                if (key !== '__maxlength') {
                    copy[key] = this.deepCopy(dict[key]);
                }
            }
            return copy;
        }
        return value;
    }

    // Main interpret method
    interpret(input: string): void {
        this.shouldQuit = false;
        const tokens = this.tokenize(input);
        for (const token of tokens) {
            if (this.shouldQuit) break;
            const value = this.parseToken(token);
            // Debug: uncomment to see execution
            // console.log(`Token: ${token}, Parsed: ${typeof value === 'object' && value !== null && 'type' in value ? 'procedure' : value}, Stack before:`, this.operandStack.length);
            this.execute(value);
        }
    }

    // Get current stack state (for debugging)
    getStack(): PostScriptValue[] {
        return [...this.operandStack];
    }

    // Get dictionary stack (for debugging)
    getDictionaryStack(): PostScriptDictionary[] {
        return [...this.dictionaryStack];
    }
}

// Export for use
export { PostScriptInterpreter, PostScriptValue, PostScriptProcedure, PostScriptDictionary };

