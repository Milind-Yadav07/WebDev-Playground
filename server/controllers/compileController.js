import vm from 'vm';

const WANDBOX_COMPILERS = {
    python: 'cpython-3.12.16',
    c: 'gcc-13.2.0-c',
    cpp: 'gcc-13.2.0',
    java: 'openjdk-jdk-21+35',
    javascript: 'nodejs-20.17.0'
};

const JUDGE0_LANGUAGE_IDS = {
    python: 71,     // Python 3
    c: 50,          // C (GCC 9.2.0)
    cpp: 54,        // C++ (GCC 9.2.0)
    java: 62,       // Java (OpenJDK 13)
    javascript: 63  // JavaScript (Node.js)
};

function executeJavaScriptInSandbox(code, stdin = '') {
    const startTime = Date.now();
    const logs = [];
    const inputLines = String(stdin || '').split(/\r?\n/);
    let inputIndex = 0;

    const formatVal = (v) => {
        if (typeof v === 'object' && v !== null) {
            try { return JSON.stringify(v, null, 2); } catch { return String(v); }
        }
        return String(v);
    };

    const customConsole = {
        log: (...args) => logs.push(args.map(formatVal).join(' ')),
        info: (...args) => logs.push(args.map(formatVal).join(' ')),
        warn: (...args) => logs.push(args.map(formatVal).join(' ')),
        error: (...args) => logs.push(args.map(formatVal).join(' ')),
    };

    const sandbox = {
        console: customConsole,
        prompt: () => (inputIndex < inputLines.length ? inputLines[inputIndex++] : ''),
        Math,
        Date,
        Array,
        Object,
        String,
        Number,
        Boolean,
        RegExp,
        JSON,
        Map,
        Set,
        WeakMap,
        WeakSet,
        Promise,
        Symbol,
        Error,
        TypeError,
        RangeError,
        SyntaxError,
        parseInt,
        parseFloat,
        isNaN,
        isFinite,
        encodeURI,
        decodeURI,
        encodeURIComponent,
        decodeURIComponent
    };

    try {
        vm.createContext(sandbox);
        vm.runInContext(code, sandbox, { timeout: 3000, displayErrors: true });
        return {
            stdout: logs.join('\n'),
            stderr: '',
            exitCode: 0,
            executionTimeMs: Date.now() - startTime
        };
    } catch (err) {
        return {
            stdout: logs.join('\n'),
            stderr: err?.stack ? err.stack.split('\n').slice(0, 4).join('\n') : String(err?.message || err),
            exitCode: 1,
            executionTimeMs: Date.now() - startTime
        };
    }
}

async function executeViaWandbox(language, code, stdin = '') {
    const compiler = WANDBOX_COMPILERS[language];
    if (!compiler) throw new Error(`Unsupported language: ${language}`);

    const preparedCode = language === 'java'
        ? code.replace(/\bpublic\s+class\s+/g, 'class ')
        : code;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
        const startTime = Date.now();
        const response = await fetch('https://wandbox.org/api/compile.json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                compiler,
                code: preparedCode,
                stdin: stdin || '',
                save: false
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`Wandbox responded with HTTP ${response.status}`);
        }

        const data = await response.json();
        const stdout = [data.compiler_output, data.program_output].filter(Boolean).join('');
        const stderr = [data.compiler_error, data.program_error].filter(Boolean).join('');
        const exitCode = data.status !== undefined ? Number(data.status) : (stderr ? 1 : 0);

        if (
            /catatonit|failed to exec pid1|Invalid compiler|no such compiler/i.test(stderr) ||
            (data.error && !stdout && !stderr)
        ) {
            throw new Error(`Wandbox infrastructure error: ${stderr || data.error}`);
        }

        return {
            stdout,
            stderr,
            exitCode,
            executionTimeMs: Date.now() - startTime
        };
    } finally {
        clearTimeout(timeoutId);
    }
}

async function executeViaJudge0(language, code, stdin = '') {
    const language_id = JUDGE0_LANGUAGE_IDS[language];
    if (!language_id) throw new Error(`Unsupported language: ${language}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
        const startTime = Date.now();
        const response = await fetch('https://ce.judge0.com/submissions?base64_encoded=false&wait=true', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                language_id,
                source_code: code,
                stdin: stdin || ''
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`Judge0 responded with HTTP ${response.status}`);
        }

        const data = await response.json();
        const stdout = data.stdout || '';
        const stderr = [data.compile_output, data.stderr, data.message].filter(Boolean).join('\n');
        const exitCode = data.status?.id === 3 ? 0 : 1;

        return {
            stdout,
            stderr,
            exitCode,
            executionTimeMs: Date.now() - startTime
        };
    } finally {
        clearTimeout(timeoutId);
    }
}

export async function compileCode(req, res) {
    const language = typeof req.body.language === 'string' ? req.body.language.toLowerCase().trim() : '';
    const code = typeof req.body.code === 'string' ? req.body.code : '';
    const stdin = typeof req.body.stdin === 'string' ? req.body.stdin : '';

    if (!['python', 'c', 'cpp', 'java', 'javascript'].includes(language)) {
        return res.status(400).json({ error: 'Unsupported programming language.' });
    }

    if (!code.trim()) {
        return res.status(400).json({ error: 'Please write some code before running.' });
    }

    if (code.length > 100000) {
        return res.status(400).json({ error: 'Code size exceeds maximum allowed limit.' });
    }

    try {
        if (language === 'javascript' && !/\b(process\.stdin|require\s*\(|fs\.)/.test(code)) {
            const result = executeJavaScriptInSandbox(code, stdin);
            return res.json(result);
        }

        try {
            const result = await executeViaWandbox(language, code, stdin);
            return res.json(result);
        } catch (primaryErr) {
            console.warn(`Primary compiler fallback triggered for ${language}:`, primaryErr.message);
            const fallbackResult = await executeViaJudge0(language, code, stdin);
            return res.json(fallbackResult);
        }
    } catch (err) {
        console.error('Code compilation error:', err.message);
        return res.status(502).json({
            error: 'Compiler service is temporarily busy. Please try running again in a moment.'
        });
    }
}
