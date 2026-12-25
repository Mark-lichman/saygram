"use client";

import { useEffect, useRef, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { DrawioEditor, type DrawioEditorHandle } from "@drawio/react";
import {
  drawioStore,
  opmStore,
  useDiagramCode,
  type DiagramStore,
} from "@/lib/diagram-store";
import { triggerDownload } from "@/lib/diagram-export";
import { blankDrawing, drawingContext, editDrawing } from "@/lib/drawio";
import { toast } from "@/lib/toast";

function reroute(store: DiagramStore) {
  try {
    const { xml, routed } = editDrawing(store.getCurrent(), {
      layout: "routes",
      nodes: [],
      edges: [],
      remove: [],
      reset: false,
    });
    if (!routed) return toast.emit("No connected lines to reroute.");
    store.commit(xml);
    toast.emit(`Rerouted ${routed} connections.`);
  } catch {
    toast.emit("Couldn't reroute the connectors.", "error");
  }
}

function loadExample() {
  const { xml } = editDrawing(blankDrawing, {
    reset: false,
    remove: [],
    nodes: [
      { id: "users", kind: "users", label: "Users", parent: "1" },
      { id: "cloud", kind: "aws", label: "AWS Cloud", parent: "1" },
      {
        id: "region",
        kind: "region",
        label: "Region · us-east-1",
        parent: "cloud",
      },
      { id: "vpc", kind: "vpc", label: "VPC · 10.0.0.0/16", parent: "region" },
      ...["a", "b"].flatMap((zone, index) => [
        { id: zone, kind: "az", label: `AZ · us-east-1${zone}`, parent: "vpc" },
        {
          id: `public-${zone}`,
          kind: "public_subnet",
          label: `Public · 10.0.${index}.0/24`,
          parent: zone,
        },
        {
          id: `alb-${zone}`,
          kind: "application_load_balancer",
          label: `Web ALB · node ${zone}`,
          parent: `public-${zone}`,
        },
        {
          id: `private-${zone}`,
          kind: "private_subnet",
          label: `Private · 10.0.${index + 10}.0/24`,
          parent: zone,
        },
        {
          id: `app-${zone}`,
          kind: "fargate",
          label: "Fargate task",
          parent: `private-${zone}`,
        },
      ]),
      { id: "db", kind: "dynamodb", label: "DynamoDB", parent: "region" },
    ],
    edges: [
      ...["a", "b"].flatMap((zone) => [
        {
          id: `entry-${zone}`,
          source: "users",
          target: `alb-${zone}`,
          label: "HTTPS",
        },
        {
          id: `route-${zone}`,
          source: `alb-${zone}`,
          target: `app-${zone}`,
          label: "",
        },
        {
          id: `data-${zone}`,
          source: `app-${zone}`,
          target: "db",
          label: "TLS",
        },
      ]),
    ],
  });
  drawioStore.commit(xml);
}

// A small OPM model: a lesson extraction step, with each shape and link kind.
function loadOpmExample() {
  const { xml } = editDrawing(blankDrawing, {
    reset: false,
    remove: [],
    nodes: [
      { id: "deck", kind: "object", label: "Slide Deck", parent: "1" },
      { id: "prompt", kind: "control_object", label: "Extraction Prompt", parent: "1" },
      { id: "extracting", kind: "process", label: "Extracting", parent: "1" },
      { id: "lesson", kind: "stateful_object", label: "Lesson", parent: "1" },
      { id: "draft", kind: "state", label: "draft", parent: "lesson" },
      { id: "approved", kind: "state", label: "approved", parent: "lesson" },
      { id: "reviewer", kind: "object", label: "Reviewer", parent: "1" },
      { id: "reviewing", kind: "human_process", label: "Reviewing", parent: "1" },
      { id: "saving", kind: "code_process", label: "Saving", parent: "1" },
      { id: "library", kind: "store", label: "Lesson Library", parent: "1" },
    ],
    edges: [
      { id: "e-deck", kind: "consumption", source: "deck", target: "extracting", label: "" },
      { id: "e-prompt", kind: "instrument", source: "prompt", target: "extracting", label: "" },
      { id: "e-draft", kind: "result", source: "extracting", target: "draft", label: "" },
      { id: "e-review-in", kind: "consumption", source: "draft", target: "reviewing", label: "" },
      { id: "e-review-out", kind: "result", source: "reviewing", target: "approved", label: "" },
      { id: "e-agent", kind: "agent", source: "reviewer", target: "reviewing", label: "" },
      { id: "e-invoke", kind: "invocation", source: "reviewing", target: "saving", label: "" },
      { id: "e-save", kind: "effect", source: "saving", target: "library", label: "" },
    ],
  });
  opmStore.commit(xml);
}

export default function DrawioCanvas({
  sessionStarted,
  opm = false,
}: {
  sessionStarted: boolean;
  opm?: boolean;
}) {
  const store = opm ? opmStore : drawioStore;
  const xml = useDiagramCode(store);
  const editor = useRef<DrawioEditorHandle>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(() => setStatus("failed"), 15000);
    return () => clearTimeout(timer);
  }, [status]);

  function save(event: { xml?: string }) {
    if (event.xml && store.commit(event.xml).persisted) {
      editor.current?.setModified(false);
    }
  }

  return (
    <section className="drawio-workspace">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {status === "loading" && (
          <StatusIndicator type="loading">Loading draw.io</StatusIndicator>
        )}
        {!sessionStarted && (!xml || drawingContext(xml)?.length === 0) && (
          <Button iconName="add-plus" onClick={opm ? loadOpmExample : loadExample}>
            {opm ? "OPM example" : "AWS example"}
          </Button>
        )}
        {xml && <Button onClick={() => reroute(store)}>Route lines</Button>}
        <Button
          iconName="download"
          disabled={!xml}
          onClick={() =>
            triggerDownload(
              new Blob([xml], { type: "application/xml" }),
              opm ? "opm.drawio" : "architecture.drawio",
            )
          }
        >
          Download .drawio
        </Button>
      </div>
      {status === "failed" && (
        <Alert
          type="warning"
          header="The draw.io editor didn't load"
          action={
            <Button
              onClick={() => {
                setAttempt((value) => value + 1);
                setStatus("loading");
              }}
            >
              Try again
            </Button>
          }
        >
          Check your connection or download the drawing to open it in draw.io.
        </Alert>
      )}
      <div className="min-h-0 flex-1">
        <DrawioEditor
          key={`${opm ? "opm" : "aws"}-${attempt}`}
          ref={editor}
          baseUrl={process.env.NEXT_PUBLIC_DRAWIO_URL}
          xml={xml || blankDrawing}
          autosave
          urlParameters={{
            dark: "auto",
            libraries: true,
            libs: opm ? "general;flowchart" : "aws4;general;flowchart",
            noSaveBtn: true,
            noExitBtn: true,
            saveAndExit: false,
            pages: false,
            format: false,
            pv: false,
          }}
          loadOptions={{
            fit: true,
            border: 24,
            maxFitScale: 0.8,
          }}
          onLoad={(event) => setStatus(event.error ? "failed" : "ready")}
          onAutosave={save}
          onSave={save}
        />
      </div>
    </section>
  );
}
