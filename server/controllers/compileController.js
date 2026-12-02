const GODBOLT_COMPILERS = {
    python: 'python312',
    c: 'cg132',
    cpp: 'g132',
    java: 'java2100'
};

const WANDBOX_COMPILERS = {
    python: 'cpython-3.12.16',
    c: 'gcc-13.2.0-c',
    cpp: 'gcc-13.2.0',
    java: 'openjdk-jdk-21+35',
    javascript: 'nodejs-20.17.0'
};

const CODAPI_SANDBOXES = {
    python: 'python',
    c: 'gcc',
    cpp: 'cpp',
    java: 'java'
};

const POSIX_SIGNALS = {
    4: 'Illegal instruction (SIGILL)',
    6: 'Aborted (SIGABRT)',
    8: 'Floating point exception (SIGFPE)',
    9: 'Process killed — Time or memory limit exceeded (SIGKILL)',
    11: 'Segmentation fault (SIGSEGV)',
    13: 'Broken pipe (SIGPIPE)',
    15: 'Terminated — Time limit exceeded (SIGTERM)'
};

const GODBOLT_TIMEOUT_MS = 25000;
const WANDBOX_TIMEOUT_MS = 25000;
const CODAPI_TIMEOUT_MS = 15000;
const MAX_CODE_LENGTH = 100000;
const MAX_STDIN_LENGTH = 50000;
const INTERACTIVE_EOF_EXIT_CODE = 99;

const ANSI_ESCAPE_REGEX = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

function stripAnsi(text) {
    return String(text || '').replace(ANSI_ESCAPE_REGEX, '');
}

/**
 * Safely transforms Java source outside of comments and string/char literals:
 * - Strips top-level `package ...;` declarations that break single-file execution.
 * - For single-file runners (Godbolt/Wandbox): removes `public` from top-level `public class`
 *   so any class name (`Main`, `Solution`, etc.) compiles cleanly.
 */
function prepareJavaCode(code, stripPublicClass = true) {
    const segments = [];
    let i = 0;
    let codeStart = 0;
    const n = code.length;

    const pushCode = (end) => {
        if (end > codeStart) {
            segments.push({ isCode: true, text: code.slice(codeStart, end) });
        }
    };

    while (i < n) {
        const ch = code[i];
        const next = code[i + 1];

        if (ch === '/' && next === '/') {
            pushCode(i);
            const start = i;
            i += 2;
            while (i < n && code[i] !== '\n') i++;
            segments.push({ isCode: false, text: code.slice(start, i) });
            codeStart = i;
            continue;
        }

        if (ch === '/' && next === '*') {
            pushCode(i);
            const start = i;
            i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
            if (i < n) i += 2;
            segments.push({ isCode: false, text: code.slice(start, i) });
            codeStart = i;
            continue;
        }

        if (ch === '"' && next === '"' && code[i + 2] === '"') {
            pushCode(i);
            const start = i;
            i += 3;
            while (i < n && !(code[i] === '"' && code[i + 1] === '"' && code[i + 2] === '"')) {
                if (code[i] === '\\') i += 2;
                else i++;
            }
            if (i < n) i += 3;
            segments.push({ isCode: false, text: code.slice(start, i) });
            codeStart = i;
            continue;
        }

        if (ch === '"' || ch === "'") {
            pushCode(i);
            const quote = ch;
            const start = i;
            i++;
            while (i < n && code[i] !== quote) {
                if (code[i] === '\\') i += 2;
                else i++;
            }
            if (i < n) i++;
            segments.push({ isCode: false, text: code.slice(start, i) });
            codeStart = i;
            continue;
        }

        i++;
    }
    pushCode(n);

    let packageStripped = false;
    for (const seg of segments) {
        if (!seg.isCode) continue;
        if (!packageStripped) {
            seg.text = seg.text.replace(/\bpackage\s+[a-zA-Z_][\w.]*\s*;/, () => {
                packageStripped = true;
                return '';
            });
        }
        if (stripPublicClass) {
            seg.text = seg.text.replace(/\bpublic\s+((?:(?:final|abstract)\s+)*class\b)/g, '$1');
        }
    }

    return segments.map((s) => s.text).join('');
}

/**
 * Instruments C, C++, and JS (when interactive mode is enabled) so reading past
 * available stdin exits cleanly with an EOF signal instead of continuing with garbage values.
 */
function prepareInteractiveCode(language, code, interactive) {
    if (!interactive) return code;

    if (language === 'c') {
        const usesInput = /\b(scanf|fgets|getchar)\s*\(/.test(code);
        const hasEofLoop = /\bwhile\s*\([^)]*(?:scanf|fgets|getchar)/.test(code);
        if (usesInput && !hasEofLoop) {
            const prefix = [
                '#include <stdio.h>',
                '#include <stdlib.h>',
                `static int __wd_eof(int r){if(r==EOF){fflush(stdout);exit(${INTERACTIVE_EOF_EXIT_CODE});}return r;}`,
                `static char* __wd_fg(char* r){if(!r){fflush(stdout);exit(${INTERACTIVE_EOF_EXIT_CODE});}return r;}`,
                '#define scanf(...) __wd_eof(scanf(__VA_ARGS__))',
                '#define fgets(...) __wd_fg(fgets(__VA_ARGS__))',
                '#define getchar() __wd_eof(getchar())',
                '#line 1'
            ].join('\n') + '\n';
            return prefix + code;
        }
    }

    if (language === 'cpp') {
        const usesInput = /\b(?:std::)?cin\s*>>|\b(?:std::)?getline\s*\(\s*(?:std::)?cin\b/.test(code);
        const hasEofLoop = /\bwhile\s*\([^)]*(?:cin|getline)/.test(code);
        if (usesInput && !hasEofLoop) {
            const prefix = [
                '#include <iostream>',
                'static struct __WdCinInit { __WdCinInit() { std::cin.exceptions(std::ios::eofbit); } } __wd_cin_init;',
                '#line 1'
            ].join('\n') + '\n';
            return prefix + code;
        }
    }

    if (language === 'javascript') {
        const usesPrompt = /\bprompt\s*\(/.test(code);
        const definesPrompt = /\bfunction\s+prompt\b|\b(?:const|let|var)\s+prompt\s*=/.test(code);
        if (usesPrompt && !definesPrompt) {
            const shim = [
                'const __wdRawIn = require("fs").readFileSync(0, "utf8");',
                'const __wdLines = __wdRawIn.length ? __wdRawIn.replace(/\\r?\\n$/, "").split(/\\r?\\n/) : [];',
                'let __wdIdx = 0;',
                'function prompt(msg = "") {',
                '  if (msg) process.stdout.write(String(msg));',
                `  if (__wdIdx >= __wdLines.length) process.exit(${INTERACTIVE_EOF_EXIT_CODE});`,
                '  return __wdLines[__wdIdx++];',
                '}'
            ].join('\n') + '\n';
            return shim + code;
        }
    }

    return code;
}

/**
 * Detects whether a non-zero execution result stopped because the program
 * requested more interactive stdin input than was supplied so far.
 */
function detectNeedsInput(language, result) {
    if (!result || result.exitCode === 0) return false;
    const stderr = String(result.stderr || '');

    if (language === 'python') {
        return /EOFError:\s*EOF when reading a line/i.test(stderr);
    }
    if (language === 'java') {
        return (
            /java\.util\.NoSuchElementException/i.test(stderr) &&
            /java\.util\.Scanner/i.test(stderr)
        ) || /java\.io\.EOFException/i.test(stderr);
    }
    if (language === 'c' || language === 'javascript') {
        return result.exitCode === INTERACTIVE_EOF_EXIT_CODE;
    }
    if (language === 'cpp') {
        return (
            result.exitCode === INTERACTIVE_EOF_EXIT_CODE ||
            (/std::__?ios_failure|ios_base::failure/i.test(stderr) && /iostream error/i.test(stderr))
        );
    }

    return false;
}

async function executeViaGodbolt(language, code, stdin = '') {
    const compilerId = GODBOLT_COMPILERS[language];
    if (!compilerId) throw new Error(`Godbolt does not support ${language}`);

    const preparedCode = language === 'java' ? prepareJavaCode(code, true) : code;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GODBOLT_TIMEOUT_MS);

    try {
        const startTime = Date.now();
        const response = await fetch(`https://godbolt.org/api/compiler/${compilerId}/compile`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                source: preparedCode,
                options: {
                    userArguments: language === 'c' ? '-lm' : '',
                    compilerOptions: { executorRequest: true },
                    filters: { execute: true },
                    executeParameters: {
                        args: [],
                        stdin: stdin || ''
                    }
                }
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`Godbolt responded with HTTP ${response.status}`);
        }

        const data = await response.json();
        const stdout = stripAnsi((data.stdout || []).map((line) => line.text).join('\n'));
        const runtimeErr = stripAnsi((data.stderr || []).map((line) => line.text).join('\n')).trim();
        const buildErr = stripAnsi((data.buildResult?.stderr || []).map((line) => line.text).join('\n')).trim();
        let stderr = runtimeErr || buildErr;

        let exitCode = typeof data.code === 'number' ? data.code : (stderr ? 1 : 0);

        if (data.timedOut) {
            exitCode = 124;
            if (!stderr) {
                stderr = 'Execution timed out (Time Limit Exceeded). Check for infinite loops or missing stdin input.';
            }
        } else if (exitCode !== 0 && !stderr && exitCode > 128 && POSIX_SIGNALS[exitCode - 128]) {
            stderr = `Runtime Error: ${POSIX_SIGNALS[exitCode - 128]} (exit code ${exitCode}).`;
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

async function executeViaWandbox(language, code, stdin = '') {
    const compiler = WANDBOX_COMPILERS[language];
    if (!compiler) throw new Error(`Unsupported language: ${language}`);

    const preparedCode = language === 'java' ? prepareJavaCode(code, true) : code;

    const payload = {
        compiler,
        code: preparedCode,
        stdin: stdin || '',
        save: false
    };

    if (language === 'c') {
        payload['compiler-option-raw'] = '-lm';
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), WANDBOX_TIMEOUT_MS);

    try {
        const startTime = Date.now();
        const response = await fetch('https://wandbox.org/api/compile.json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`Wandbox responded with HTTP ${response.status}`);
        }

        const data = await response.json();
        const stdout = [data.compiler_output, data.program_output].filter(Boolean).join('\n');
        let stderr = [data.compiler_error, data.program_error].filter(Boolean).join('\n');

        const hasStatus = data.status !== undefined && data.status !== null && data.status !== '';
        const exitCode = hasStatus ? Number(data.status) : (data.signal ? 1 : (stderr ? 1 : 0));

        const isInfraError =
            /catatonit|failed to exec pid1|Invalid compiler|no such compiler|OCI runtime error|crun:|Resource temporarily unavailable/i.test(stderr) ||
            (exitCode === 126 && /OCI|crun|exec|permission|runtime/i.test(stderr)) ||
            (data.error && !stdout && !stderr);

        if (isInfraError) {
            throw new Error(`Wandbox infrastructure error: ${stderr || data.error}`);
        }

        if (exitCode !== 0 && !stderr) {
            if (data.signal) {
                stderr = `Runtime Error: Program terminated by signal (${data.signal}).`;
            } else if (exitCode > 128 && POSIX_SIGNALS[exitCode - 128]) {
                stderr = `Runtime Error: ${POSIX_SIGNALS[exitCode - 128]} (exit code ${exitCode}).`;
            }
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

async function executeViaCodapi(language, code, stdin = '') {
    const sandbox = CODAPI_SANDBOXES[language];
    if (!sandbox) throw new Error(`Codapi does not support ${language}`);

    const preparedCode = language === 'java' ? prepareJavaCode(code, false) : code;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CODAPI_TIMEOUT_MS);

    try {
        const startTime = Date.now();
        const response = await fetch('https://api.codapi.org/v1/exec', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sandbox,
                command: 'run',
                files: { '': preparedCode },
                stdin: stdin || ''
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`Codapi responded with HTTP ${response.status}`);
        }

        const data = await response.json();
        return {
            stdout: data.stdout || '',
            stderr: data.stderr || '',
            exitCode: data.ok ? 0 : 1,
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
    const interactive = req.body.interactive !== false;

    if (!['python', 'c', 'cpp', 'java', 'javascript'].includes(language)) {
        return res.status(400).json({ error: 'Unsupported programming language.' });
    }

    if (!code.trim()) {
        return res.status(400).json({ error: 'Please write some code before running.' });
    }

    if (code.length > MAX_CODE_LENGTH) {
        return res.status(400).json({ error: 'Code size exceeds maximum allowed limit (100 KB).' });
    }

    if (stdin.length > MAX_STDIN_LENGTH) {
        return res.status(400).json({ error: 'Input exceeds maximum allowed limit (50 KB).' });
    }

    const executableCode = prepareInteractiveCode(language, code, interactive);

    const providers = language === 'javascript'
        ? [{ name: 'Wandbox', fn: executeViaWandbox }]
        : [
            { name: 'Godbolt', fn: executeViaGodbolt },
            { name: 'Wandbox', fn: executeViaWandbox },
            { name: 'Codapi', fn: executeViaCodapi }
        ];

    let lastError = null;
    for (const provider of providers) {
        try {
            const result = await provider.fn(language, executableCode, stdin);

            if (interactive && detectNeedsInput(language, result)) {
                return res.json({
                    stdout: result.stdout,
                    stderr: '',
                    exitCode: null,
                    needsInput: true,
                    executionTimeMs: result.executionTimeMs
                });
            }

            return res.json({
                ...result,
                needsInput: false
            });
        } catch (err) {
            lastError = err;
            console.warn(`Compiler provider ${provider.name} failed for ${language}:`, err.message);
        }
    }

    if (lastError?.name === 'AbortError') {
        return res.json({
            stdout: '',
            stderr: 'Execution timed out (Time Limit Exceeded). Check for infinite loops.',
            exitCode: 124,
            needsInput: false,
            executionTimeMs: GODBOLT_TIMEOUT_MS
        });
    }

    console.error('All compiler providers failed:', lastError?.message);
    return res.status(502).json({
        error: 'Compiler service is temporarily busy. Please try running again in a moment.'
    });
}
