import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { Button, Modal, SegmentedControl } from "../ui";
import { generatePythonSnippet, generateTypeScriptSnippet } from "../lib/policyEngine";
import type { PolicyConfig } from "../lib/types";

export type ExportFormat = "json" | "py" | "ts";

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  policy: PolicyConfig;
  initialFormat?: ExportFormat;
}

export function ExportPolicyModal({
  open,
  onClose,
  policy,
  initialFormat = "json",
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setFormat(initialFormat);
      setCopied(false);
    }
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [open, initialFormat]);

  const output =
    format === "json"
      ? JSON.stringify(policy, null, 2)
      : format === "py"
        ? generatePythonSnippet(policy)
        : generateTypeScriptSnippet(policy);

  const markCopied = () => {
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1800);
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(output);
        markCopied();
        return;
      }
    } catch {
      // Fall back to execCommand below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = output;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) markCopied();
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const ext = format;
    const mime =
      format === "json"
        ? "application/json"
        : format === "py"
          ? "text/x-python"
          : "text/typescript";
    const blob = new Blob([output], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${policy.policy_id}.${ext}`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Export Production Policy"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs text-text-tertiary">
            {policy.schema_version} · {policy.policy_id}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleDownload} className="gap-1.5">
              <Download className="h-4 w-4" />
              Download .{format}
            </Button>
            <Button variant="primary" size="sm" onClick={handleCopy} className="gap-1.5">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy Artifact"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="max-h-[62vh] space-y-3 overflow-y-auto sm:max-h-[72vh] sm:space-y-4">
        {/* Compact mobile deploy summary */}
        <ol className="space-y-1 rounded-md border border-border bg-background px-3 py-2.5 text-[11px] leading-relaxed text-text-secondary sm:hidden">
          <li>
            <strong className="text-text-primary">1. Version in Git:</strong> Commit{" "}
            <code className="font-mono">policy.json</code> for legal/editorial sign-off.
          </li>
          <li>
            <strong className="text-text-primary">2. Run after API:</strong> Pass each Pangram result into
            the Python or TS evaluator.
          </li>
          <li>
            <strong className="text-text-primary">3. Route:</strong> Advance{" "}
            <code className="font-mono">ALLOW</code>, queue <code className="font-mono">HUMAN_REVIEW</code>,
            escalate <code className="font-mono">ESCALATE</code>.
          </li>
        </ol>

        {/* Desktop 3-column deploy strip */}
        <div className="hidden gap-2.5 sm:grid sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background p-3">
            <div className="text-xs font-bold text-text-primary">1. Version in Git</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-text-secondary">
              Commit <code className="font-mono">policy.json</code> for legal, editorial, or security review.
            </p>
          </div>
          <div className="rounded-md border border-border bg-background p-3">
            <div className="text-xs font-bold text-text-primary">2. Run After Pangram API</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-text-secondary">
              Pass each <code className="font-mono">v3</code> or Bulk API result into the Python or TS evaluator.
            </p>
          </div>
          <div className="rounded-md border border-border bg-background p-3">
            <div className="text-xs font-bold text-text-primary">3. Route by Verdict</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-text-secondary">
              Advance <code className="font-mono">ALLOW</code>, queue <code className="font-mono">HUMAN_REVIEW</code>, escalate <code className="font-mono">ESCALATE</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-xs text-text-secondary">
            Zero external dependencies — includes usage snippet at the bottom.
          </p>
          <SegmentedControl
            value={format}
            onChange={(val) => {
              setFormat(val);
              setCopied(false);
            }}
            options={[
              { value: "json", label: "policy.json" },
              { value: "py", label: "Python" },
              { value: "ts", label: "TypeScript" },
            ]}
          />
        </div>

        <pre className="max-h-[220px] overflow-auto rounded-md border border-border bg-background p-3.5 font-mono text-xs leading-relaxed text-text-primary sm:max-h-[340px] sm:p-4">
          <code>{output}</code>
        </pre>
      </div>
    </Modal>
  );
}
