import React, { createContext, useContext, useState, useCallback } from 'react';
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

export const EditorProvider = ({ children }) => {
    const [activeLanguage, setActiveLanguage] = useState('python');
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

    // Compiler input (stdin) & execution output
    const [stdin, setStdin] = useState('');
    const [isRunning, setIsRunning] = useState(false);
    const [compileResult, setCompileResult] = useState({
        stdout: '',
        stderr: '',
        exitCode: null,
        executionTimeMs: null
    });
    const [lastRunBy, setLastRunBy] = useState(null);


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
        }
        setCompileResult({
            stdout: '',
            stderr: '',
            exitCode: null,
            executionTimeMs: null
        });
        setActiveSnippet({
            snippetId: snippet.snippetId,
            title: snippet.title,
            language: snippet.language,
            userId: snippet.userId,
            authorUsername: snippet.authorUsername
        });
    }, []);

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
        setCompileResult({
            stdout: '',
            stderr: '',
            exitCode: null,
            executionTimeMs: null
        });
        setLastRunBy(null);
    }, []);

    const runCode = useCallback(async () => {
        if (activeLanguage === 'web') {
            const snapshot = {
                html,
                css,
                js,
                runId: Date.now()
            };
            setWebPreviewSnapshot(snapshot);
            return { language: 'web', webSnapshot: snapshot };
        }

        const codeToRun = codeByLang[activeLanguage] || '';
        setIsRunning(true);
        setCompileResult({
            stdout: '',
            stderr: '',
            exitCode: null,
            executionTimeMs: null
        });

        let finalResult = {
            stdout: '',
            stderr: '',
            exitCode: null,
            executionTimeMs: null
        };

        try {
            const response = await fetch(`${BASE_URL}/api/compile`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    language: activeLanguage,
                    code: codeToRun,
                    stdin
                })
            });

            const data = await response.json();
            if (!response.ok) {
                finalResult = {
                    stdout: '',
                    stderr: data.error || 'Execution failed.',
                    exitCode: 1,
                    executionTimeMs: null
                };
            } else {
                finalResult = {
                    stdout: data.stdout || '',
                    stderr: data.stderr || '',
                    exitCode: data.exitCode ?? 0,
                    executionTimeMs: data.executionTimeMs ?? null
                };
            }
            setCompileResult(finalResult);
        } catch (err) {
            finalResult = {
                stdout: '',
                stderr: `Unable to reach compiler server (${err.message}). Make sure the backend server is running.`,
                exitCode: 1,
                executionTimeMs: null
            };
            setCompileResult(finalResult);
        } finally {
            setIsRunning(false);
        }

        return { language: activeLanguage, result: finalResult };
    }, [activeLanguage, codeByLang, stdin, html, css, js]);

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
        stdin, setStdin,
        isRunning,
        setIsRunning,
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


