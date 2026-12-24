import { findGuide } from "~/features/docs/guides";

// How this project's app sends a bug report, for the empty Reports tab.
export function reportSnippet(project: {
  id: string;
  platform: string;
  baseUrl: string;
  publicKey: string;
}) {
  const guide = findGuide(project.platform);
  if (guide?.id === "rust") {
    return {
      language: "rust",
      code: `soroi_monitor::send_report(soroi_monitor::Report {
    message: text,
    email: Some(email),
})?;`,
    };
  }
  if (guide?.sdk === "js") {
    return {
      language: "js",
      code: `await Errors.sendReport({ message: text, email });`,
    };
  }
  return {
    language: "sh",
    code: `curl ${project.baseUrl}/api/${project.id}/reports \\
  -H "X-Monitor-Key: ${project.publicKey}" \\
  -H "Content-Type: application/json" \\
  -d '{ "message": "The export button does nothing." }'`,
  };
}
