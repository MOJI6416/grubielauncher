import { Component, ErrorInfo, ReactNode } from "react";
import i18n from "../i18n";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { reportLauncherError } from "../utilities/clientErrorReport";
import { recordError } from "../utilities/errorToast";
import { Grubie } from "../features/grubie/Grubie";
import { LocalErrorBoundary } from "./LocalErrorBoundary";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  summary: string;
  details: string;
}

const EMPTY: ErrorBoundaryState = { hasError: false, summary: "", details: "" };

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = EMPTY;

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      summary: `${error.name}: ${error.message}`,
      details: error.stack || "",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ErrorBoundary]", error, info.componentStack);

    const details = [error.stack, info.componentStack]
      .filter(Boolean)
      .join("\n");
    this.setState({ details });

    try {
      recordError(
        i18n.t("errorBoundary.title"),
        [`${error.name}: ${error.message}`, details].filter(Boolean).join("\n"),
      );
    } catch {}

    try {
      reportLauncherError(
        `${error.name}: ${error.message}`,
        details,
        i18n.language,
      );
    } catch {}
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleCopy = async (): Promise<void> => {
    const text = [this.state.summary, this.state.details]
      .filter(Boolean)
      .join("\n");

    await copyWithFeedback(text);
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background p-8">
        <div className="surface-lit relative flex w-full max-w-lg flex-col gap-4 rounded-xl border border-destructive/35 bg-surface-2 p-5">
          <LocalErrorBoundary fallback={null}>
            <Grubie
              mood="broken"
              greeting="crash"
              className="absolute bottom-full left-5 -mb-1"
            />
          </LocalErrorBoundary>
          <div className="flex flex-col gap-1.5">
            <p className="text-base font-semibold text-foreground">
              {i18n.t("errorBoundary.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {i18n.t("errorBoundary.description")}
            </p>
          </div>

          {this.state.summary && (
            <pre className="max-h-40 overflow-auto rounded-lg bg-surface-1 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
              {this.state.summary}
            </pre>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => void this.handleCopy()}
              className="h-9 rounded-md border border-border px-3 text-sm text-foreground transition-colors hover:bg-surface-3"
            >
              {i18n.t("errorBoundary.copy")}
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {i18n.t("errorBoundary.reload")}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
