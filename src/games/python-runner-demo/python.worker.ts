// Keep interpreter startup and user-edited scripts off the game UI thread.
const indexURL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
const runtime = import(/* @vite-ignore */ indexURL + 'pyodide.mjs')
  .then(({ loadPyodide }) => loadPyodide({ indexURL }));

self.onmessage = async ({ data: code }: MessageEvent<string>) => {
  try {
    const pyodide = await runtime;
    // Reuse the interpreter but give each script a fresh global namespace.
    const globals = pyodide.toPy({});
    try {
      const result = await pyodide.runPythonAsync(code + '\nresult', { globals });
      try {
        self.postMessage({ maze: result.toJs({ dict_converter: Object.fromEntries }) });
      } finally {
        result?.destroy?.();
      }
    } finally {
      globals.destroy();
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
