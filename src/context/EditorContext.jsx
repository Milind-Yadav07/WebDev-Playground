import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { BASE_URL } from '../api/config';


const EditorContext = createContext();

export const COMPILER_LANGUAGES = {
    python: {
        id: 'python',
        name: 'Python',
        fileName: 'main.py',
        extension: 'py',
        defaultCode: `# Online Python Compiler (Interpreter) to run Python online.
# Write Python 3 code in this online editor and run it.

def greet(name):
    return f"Hello, {name}! Welcome to the Online Compiler."

print(greet("Developer"))

numbers = [1, 2, 3, 4, 5]
squares = [n ** 2 for n in numbers]
print("Squares:", squares)
`
    },
    c: {
        id: 'c',
        name: 'C',
        fileName: 'main.c',
        extension: 'c',
        defaultCode: `// Online C Compiler to run C program online
#include <stdio.h>

int main() {
    printf("Hello, World from C Compiler!\\n");

    int sum = 0;
    for (int i = 1; i <= 5; i++) {
        sum += i;
    }
    printf("Sum of 1 to 5 = %d\\n", sum);

    return 0;
}
`
    },
    cpp: {
        id: 'cpp',
        name: 'C++',
        fileName: 'main.cpp',
        extension: 'cpp',
        defaultCode: `// Online C++ Compiler to run C++ program online
#include <iostream>
#include <vector>
using namespace std;

int main() {
    cout << "Hello, World from C++ Compiler!" << endl;

    vector<int> nums = {10, 20, 30, 40, 50};
    int total = 0;
    for (int x : nums) total += x;

    cout << "Vector Sum = " << total << endl;
    return 0;
}
`
    },
    java: {
        id: 'java',
        name: 'Java',
        fileName: 'Main.java',
        extension: 'java',
        defaultCode: `// Online Java Compiler
// Use this editor to write, compile and run your Java code online

public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World from Java Compiler!");

        int[] arr = {2, 4, 6, 8, 10};
        int sum = 0;
        for (int n : arr) {
            sum += n;
        }
        System.out.println("Array Sum = " + sum);
    }
}
`
    },
    javascript: {
        id: 'javascript',
        name: 'JavaScript',
        fileName: 'index.js',
        extension: 'js',
        defaultCode: `// Online JavaScript Runner (Node.js / ES6)
// Write, edit and run your JavaScript code online

function fibonacci(n) {
  const seq = [0, 1];
  for (let i = 2; i < n; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  return seq.slice(0, n);
}

console.log("Hello, World from JavaScript!");
console.log("First 8 Fibonacci numbers:", fibonacci(8).join(", "));
`
    },
    web: {
        id: 'web',
        name: 'HTML / CSS / JS',
        fileName: 'index.html',
        extension: 'html'
    }
};

const DEFAULT_WEB_HTML = `<div class="box">
  <h2>HTML / CSS / JS Compiler</h2>
  <p>Write your web code on the left and click <b>Run</b> to render the output.</p>
  <button id="btn">Click Me (<span id="counter">0</span>)</button>
</div>`;

const DEFAULT_WEB_CSS = `body {
  font-family: system-ui, -apple-system, sans-serif;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 90vh;
  margin: 0;
  background: #f8fafc;
  color: #0f172a;
}

.box {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 2rem;
  max-width: 420px;
  text-align: center;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}

h2 {
  margin: 0 0 0.5rem;
}

p {
  color: #475569;
  font-size: 0.92rem;
  margin-bottom: 1.25rem;
}

button {
  background: #a100ff;
  color: #ffffff;
  border: none;
  padding: 0.6rem 1.2rem;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: #7500c0;
}`;


const DEFAULT_WEB_JS = `let count = 0;
const btn = document.getElementById('btn');
const counter = document.getElementById('counter');

btn.addEventListener('click', () => {
  count++;
  counter.textContent = count;
  console.log("Button clicked:", count);
});`;

export const useEditor = () => {
    return useContext(EditorContext);
};

function formatInteractiveTranscript(rawStdout, inputSteps) {
    if (!inputSteps || inputSteps.length === 0) return rawStdout;
    let result = '';
    let cursor = 0;

    for (const step of inputSteps) {
        const offset = Math.min(step.rawOffset, rawStdout.length);
        if (offset > cursor) {
            result += rawStdout.slice(cursor, offset);
        }
        if (rawStdout[offset] === '\n') {
            result += `\n${step.value}\n`;
            cursor = offset + 1;
        } else {
            result += `${step.value}\n`;
            cursor = offset;
        }
    }

    if (cursor < rawStdout.length) {
        result += rawStdout.slice(cursor);
    }
    return result;
}

const EMPTY_COMPILE_RESULT = {
    stdout: '',
    stderr: '',
    exitCode: null,
    executionTimeMs: null
};

export const EditorProvider = ({ children }) => {
    const [activeLanguage, setActiveLanguageState] = useState('python');
    const activeLanguageRef = useRef('python');
    const runningByLangRef = useRef({});
    const runRequestIdsRef = useRef({});
    const runAbortControllersRef = useRef({});
    const interactiveSessionsRef = useRef({});

    const [codeByLang, setCodeByLang] = useState({
        python: COMPILER_LANGUAGES.python.defaultCode,
        c: COMPILER_LANGUAGES.c.defaultCode,
        cpp: COMPILER_LANGUAGES.cpp.defaultCode,
        java: COMPILER_LANGUAGES.java.defaultCode,
        javascript: COMPILER_LANGUAGES.javascript.defaultCode
    });

    // Web (HTML/CSS/JS) state
    const [html, setHtml] = useState(DEFAULT_WEB_HTML);
    const [css, setCss] = useState(DEFAULT_WEB_CSS);
    const [js, setJs] = useState(DEFAULT_WEB_JS);
    const [webPreviewSnapshot, setWebPreviewSnapshot] = useState({
        html: DEFAULT_WEB_HTML,
        css: DEFAULT_WEB_CSS,
        js: DEFAULT_WEB_JS,
        runId: 1
    });

    // Per-language interactive compiler execution state (persists when switching compilers)
    const [runningByLang, setRunningByLang] = useState({});
    const [waitingForInputByLang, setWaitingForInputByLang] = useState({});
    const [resultsByLang, setResultsByLang] = useState({});
    const [lastRunByLang, setLastRunByLang] = useState({});

    const isRunning = Boolean(runningByLang[activeLanguage]);
    const isWaitingForInput = Boolean(waitingForInputByLang[activeLanguage]);
    const compileResult = resultsByLang[activeLanguage] || EMPTY_COMPILE_RESULT;
    const lastRunBy = lastRunByLang[activeLanguage] || null;

    const setIsRunning = useCallback((val, lang) => {
        const targetLang = lang || activeLanguageRef.current;
        const boolVal = Boolean(val);
        runningByLangRef.current[targetLang] = boolVal;
        setRunningByLang((prev) => (prev[targetLang] === boolVal ? prev : { ...prev, [targetLang]: boolVal }));
    }, []);

    const setCompileResult = useCallback((result, lang) => {
        const targetLang = lang || activeLanguageRef.current;
        setResultsByLang((prev) => ({ ...prev, [targetLang]: result }));
    }, []);

    const setLastRunBy = useCallback((runner, lang) => {
        const targetLang = lang || activeLanguageRef.current;
        setLastRunByLang((prev) => ({ ...prev, [targetLang]: runner }));
    }, []);

    const setWaitingForInput = useCallback((val, lang) => {
        const targetLang = lang || activeLanguageRef.current;
        const boolVal = Boolean(val);
        setWaitingForInputByLang((prev) => (prev[targetLang] === boolVal ? prev : { ...prev, [targetLang]: boolVal }));
    }, []);

    const setActiveLanguage = useCallback((nextLang) => {
        if (!nextLang || activeLanguageRef.current === nextLang) return;
        activeLanguageRef.current = nextLang;
        setActiveLanguageState(nextLang);
    }, []);


    // Active loaded Cloud Code Snippet metadata
    const [activeSnippet, setActiveSnippet] = useState(null);

    const currentCode = codeByLang[activeLanguage] || '';

    const loadSnippet = useCallback((snippet) => {
        if (!snippet || !COMPILER_LANGUAGES[snippet.language]) return;
        setActiveLanguage(snippet.language);
        if (snippet.language === 'web') {
            const loadedHtml = snippet.html ?? '';
            const loadedCss = snippet.css ?? '';
            const loadedJs = snippet.js ?? '';
            setHtml(loadedHtml);
            setCss(loadedCss);
            setJs(loadedJs);
            setWebPreviewSnapshot({
                html: loadedHtml,
                css: loadedCss,
                js: loadedJs,
                runId: Date.now()
            });
        } else {
            setCodeByLang(prev => ({
                ...prev,
                [snippet.language]: snippet.code ?? ''
            }));
            interactiveSessionsRef.current[snippet.language] = null;
            setWaitingForInput(false, snippet.language);
            setCompileResult(EMPTY_COMPILE_RESULT, snippet.language);
            setLastRunBy(null, snippet.language);
        }
        setActiveSnippet({
            snippetId: snippet.snippetId,
            title: snippet.title,
            language: snippet.language,
            userId: snippet.userId,
            authorUsername: snippet.authorUsername
        });
    }, [setActiveLanguage, setCompileResult, setLastRunBy, setWaitingForInput]);

    const clearActiveSnippet = useCallback(() => {
        setActiveSnippet(null);
        const url = new URL(window.location);
        if (url.searchParams.has('snippet')) {
            url.searchParams.delete('snippet');
            window.history.pushState({}, '', url);
        }
    }, []);




    const setCurrentCode = useCallback((newCode) => {
        setCodeByLang(prev => ({
            ...prev,
            [activeLanguage]: newCode
        }));
    }, [activeLanguage]);

    const setLanguageCode = useCallback((lang, newCode) => {
        setCodeByLang(prev => ({
            ...prev,
            [lang]: newCode
        }));
    }, []);

    const clearOutput = useCallback(() => {
        const lang = activeLanguageRef.current;
        if (runAbortControllersRef.current[lang]) {
            runAbortControllersRef.current[lang].abort();
            runAbortControllersRef.current[lang] = null;
        }
        runRequestIdsRef.current[lang] = (runRequestIdsRef.current[lang] || 0) + 1;
        interactiveSessionsRef.current[lang] = null;
        setWaitingForInput(false, lang);
        setIsRunning(false, lang);
        setCompileResult(EMPTY_COMPILE_RESULT, lang);
        setLastRunBy(null, lang);
    }, [setIsRunning, setCompileResult, setLastRunBy, setWaitingForInput]);

    const executeInteractiveStep = useCallback(async ({ language, code, inputSteps, preserveStdout }) => {
        if (runAbortControllersRef.current[language]) {
            runAbortControllersRef.current[language].abort();
        }
        const controller = new AbortController();
        runAbortControllersRef.current[language] = controller;
        const requestId = (runRequestIdsRef.current[language] || 0) + 1;
        runRequestIdsRef.current[language] = requestId;

        const stdinPayload = inputSteps.length > 0
            ? `${inputSteps.map((s) => s.value).join('\n')}\n`
            : '';

        setWaitingForInput(false, language);
        setIsRunning(true, language);

        if (preserveStdout !== undefined) {
            setCompileResult({
                stdout: preserveStdout,
                stderr: '',
                exitCode: null,
                executionTimeMs: null
            }, language);
        } else {
            setCompileResult(EMPTY_COMPILE_RESULT, language);
        }

        let finalResult = EMPTY_COMPILE_RESULT;

        try {
            const response = await fetch(`${BASE_URL}/api/compile`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    language,
                    code,
                    stdin: stdinPayload,
                    interactive: true
                }),
                signal: controller.signal
            });

            if (requestId !== runRequestIdsRef.current[language]) return null;

            const contentType = response.headers.get('content-type') || '';
            let data = null;
            if (contentType.includes('application/json')) {
                try {
                    data = await response.json();
                } catch {
                    data = null;
                }
            }

            if (requestId !== runRequestIdsRef.current[language]) return null;

            if (!response.ok) {
                interactiveSessionsRef.current[language] = null;
                const fallbackErr = response.status >= 500
                    ? 'Compiler server is waking up or temporarily unavailable. Please try again in a moment.'
                    : 'Execution failed.';
                finalResult = {
                    stdout: '',
                    stderr: data?.error || fallbackErr,
                    exitCode: 1,
                    executionTimeMs: null
                };
                setCompileResult(finalResult, language);
                return { language, result: finalResult, needsInput: false };
            }

            if (!data) {
                interactiveSessionsRef.current[language] = null;
                finalResult = {
                    stdout: '',
                    stderr: 'Unexpected response from compiler server. Please try again.',
                    exitCode: 1,
                    executionTimeMs: null
                };
                setCompileResult(finalResult, language);
                return { language, result: finalResult, needsInput: false };
            }

            const rawStdout = data.stdout || '';
            const formattedStdout = formatInteractiveTranscript(rawStdout, inputSteps);

            if (data.needsInput) {
                interactiveSessionsRef.current[language] = {
                    language,
                    code,
                    rawPromptLength: rawStdout.length,
                    formattedPrompt: formattedStdout,
                    inputSteps
                };
                finalResult = {
                    stdout: formattedStdout,
                    stderr: '',
                    exitCode: null,
                    executionTimeMs: null
                };
                setCompileResult(finalResult, language);
                setWaitingForInput(true, language);
                return { language, result: finalResult, needsInput: true };
            }

            interactiveSessionsRef.current[language] = null;
            finalResult = {
                stdout: formattedStdout,
                stderr: data.stderr || '',
                exitCode: data.exitCode ?? 0,
                executionTimeMs: data.executionTimeMs ?? null
            };
            setCompileResult(finalResult, language);
            return { language, result: finalResult, needsInput: false };
        } catch (err) {
            if (err?.name === 'AbortError' || requestId !== runRequestIdsRef.current[language]) {
                return null;
            }
            interactiveSessionsRef.current[language] = null;
            finalResult = {
                stdout: '',
                stderr: err instanceof TypeError
                    ? 'Unable to reach compiler server. Please check your connection or try again in a moment.'
                    : `Unable to reach compiler server (${err.message}).`,
                exitCode: 1,
                executionTimeMs: null
            };
            setCompileResult(finalResult, language);
            return { language, result: finalResult, needsInput: false };
        } finally {
            if (requestId === runRequestIdsRef.current[language]) {
                runAbortControllersRef.current[language] = null;
                setIsRunning(false, language);
            }
        }
    }, [setIsRunning, setCompileResult, setWaitingForInput]);

    const runCode = useCallback(async () => {
        if (activeLanguage === 'web') {
            const snapshot = {
                html,
                css,
                js,
                runId: Date.now()
            };
            setWebPreviewSnapshot(snapshot);
            return { language: 'web', webSnapshot: snapshot, needsInput: false };
        }

        const targetLanguage = activeLanguage;
        if (runningByLangRef.current[targetLanguage]) return null;

        const codeToRun = codeByLang[targetLanguage] || '';
        interactiveSessionsRef.current[targetLanguage] = null;

        return executeInteractiveStep({
            language: targetLanguage,
            code: codeToRun,
            inputSteps: []
        });
    }, [activeLanguage, codeByLang, html, css, js, executeInteractiveStep]);

    const submitTerminalInput = useCallback(async (inputValue) => {
        const lang = activeLanguageRef.current;
        const session = interactiveSessionsRef.current[lang];
        if (!session || runningByLangRef.current[lang]) return null;

        const nextSteps = [
            ...session.inputSteps,
            { rawOffset: session.rawPromptLength, value: inputValue }
        ];
        const previewStdout = `${session.formattedPrompt}${inputValue}\n`;

        return executeInteractiveStep({
            language: session.language,
            code: session.code,
            inputSteps: nextSteps,
            preserveStdout: previewStdout
        });
    }, [executeInteractiveStep]);

    const value = {
        activeLanguage,
        setActiveLanguage,
        languages: COMPILER_LANGUAGES,
        codeByLang,
        currentCode,
        setCurrentCode,
        setLanguageCode,
        html, setHtml,
        css, setCss,
        js, setJs,
        webPreviewSnapshot,
        setWebPreviewSnapshot,
        isRunning,
        setIsRunning,
        isWaitingForInput,
        submitTerminalInput,
        compileResult,
        setCompileResult,
        lastRunBy,
        setLastRunBy,
        clearOutput,
        runCode,
        activeSnippet,
        setActiveSnippet,
        loadSnippet,
        clearActiveSnippet
    };





    return (
        <EditorContext.Provider value={value}>
            {children}
        </EditorContext.Provider>
    );
};


