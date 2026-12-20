"use client";

import { useEffect, useRef, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { DrawioEditor, type DrawioEditorHandle } from "@drawio/react";
import { drawioStore, useDiagramCode } from "@/lib/diagram-store";
import { triggerDownload } from "@/lib/diagram-export";
import { blankDrawing, drawingContext, editDrawing } from "@/lib/drawio";
import { toast } from "@/lib/toast";

function reroute() {
  try {
    const { xml, routed } = editDrawing(drawioStore.getCurrent(), {
      layout: "routes",
      nodes: [],
      edges: [],
      remove: [],
      reset: false,
    });
    if (!routed) return toast.emit("No connected lines to reroute.");
    drawioStore.commit(xml);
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

export default function DrawioCanvas({
  sessionStarted,
}: {
  sessionStarted: boolean;
}) {
  const xml = useDiagramCode(drawioStore);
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
    if (event.xml && drawioStore.commit(event.xml).persisted) {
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
          <Button iconName="add-plus" onClick={loadExample}>
            AWS example
          </Button>
        )}
        {xml && <Button onClick={reroute}>Route lines</Button>}
        <Button
          iconName="download"
          disabled={!xml}
          onClick={() =>
            triggerDownload(
              new Blob([xml], { type: "application/xml" }),
              "architecture.drawio",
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
          key={attempt}
          ref={editor}
          baseUrl={process.env.NEXT_PUBLIC_DRAWIO_URL}
          xml={xml || blankDrawing}
          autosave
          urlParameters={{
            dark: "auto",
            libraries: true,
            libs: "aws4;general;flowchart",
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
