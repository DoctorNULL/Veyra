import { KeyValueTable } from "./KeyValueTable";
import { emptyHeader } from "../models/request";
import type { RequestBody } from "../models/request";

interface BodyEditorProps {
  body: RequestBody;
  onChange: (body: RequestBody) => void;
}

const MODES: Array<{ value: RequestBody["mode"]; label: string }> = [
  { value: "none", label: "None" },
  { value: "json", label: "JSON" },
  { value: "form-urlencoded", label: "Form URL Encoded" },
  { value: "multipart", label: "Multipart Form" },
  { value: "raw", label: "Raw" }
];

const TEXTAREA_CLASS =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950";

export function BodyEditor({ body, onChange }: BodyEditorProps) {
  const changeMode = (mode: RequestBody["mode"]) => {
    switch (mode) {
      case "none":
        onChange({ mode: "none" });
        break;
      case "json":
        onChange({ mode: "json", content: "" });
        break;
      case "raw":
        onChange({ mode: "raw", content: "", contentType: "text/plain" });
        break;
      case "form-urlencoded":
        onChange({ mode: "form-urlencoded", fields: [] });
        break;
      case "multipart":
        onChange({ mode: "multipart", fields: [] });
        break;
    }
  };

  return (
    <div>
      <div className="mb-3 flex gap-1">
        {MODES.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => changeMode(option.value)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              body.mode === option.value
                ? "bg-veyra-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {body.mode === "none" && (
        <p className="text-sm text-slate-500 dark:text-slate-400">This request has no body.</p>
      )}

      {body.mode === "json" && (
        <textarea
          rows={10}
          value={body.content}
          placeholder={'{\n  "key": "value"\n}'}
          onChange={(event) => onChange({ mode: "json", content: event.target.value })}
          className={TEXTAREA_CLASS}
          spellCheck={false}
        />
      )}

      {body.mode === "raw" && (
        <div className="space-y-2">
          <input
            value={body.contentType}
            placeholder="Content-Type (e.g. text/plain, application/xml)"
            onChange={(event) => onChange({ ...body, contentType: event.target.value })}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <textarea
            rows={8}
            value={body.content}
            onChange={(event) => onChange({ ...body, content: event.target.value })}
            className={TEXTAREA_CLASS}
            spellCheck={false}
          />
        </div>
      )}

      {(body.mode === "form-urlencoded" || body.mode === "multipart") && (
        <KeyValueTable
          rows={body.fields}
          onChange={(fields) => onChange({ ...body, fields })}
          createRow={emptyHeader}
          addLabel="Add field"
        />
      )}
    </div>
  );
}
