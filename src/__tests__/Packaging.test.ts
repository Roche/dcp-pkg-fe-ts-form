import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";

test("emitted declarations resolve and retain the parent type for consumers", () => {
    const root = path.resolve(__dirname, "../..");
    const temporaryDirectory = fs.mkdtempSync(path.join(root, "node_modules", ".form-package-test-"));

    try {
        const configFile = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
        expect(configFile.error).toBeUndefined();
        const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root);
        expect(config.errors).toEqual([]);

        const build = ts.createProgram([path.join(root, "src/index.ts")], {
            ...config.options,
            outDir: path.join(temporaryDirectory, "dist"),
            declaration: true,
            emitDeclarationOnly: true,
        });
        const emit = build.emit();
        expect([...ts.getPreEmitDiagnostics(build), ...emit.diagnostics]).toEqual([]);

        const consumerPath = path.join(temporaryDirectory, "consumer.ts");
        fs.writeFileSync(consumerPath, `
            import { FormControl, FormService } from "./dist";
            const parent = new FormControl<string>("field").parent;
            if (parent instanceof FormService) parent.getPath();
            // @ts-expect-error a parent cannot be a number
            const invalidParent: NonNullable<typeof parent> = 42;
        `);
        const consumer = ts.createProgram([consumerPath], {
            ...config.options,
            strict: true,
            skipLibCheck: false,
            noEmit: true,
        });
        const diagnostics = ts.getPreEmitDiagnostics(consumer);
        expect(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
            getCurrentDirectory: () => root,
            getCanonicalFileName: fileName => fileName,
            getNewLine: () => "\n",
        })).toBe("");
    } finally {
        fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
});
